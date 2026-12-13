package parser

import (
	"fmt"
	"go/ast"
	"go/scanner"
	"go/token"
	"path"
	"strings"

	"github.com/gnolang/gno/gnovm/pkg/gnolang"
	gnoparser "github.com/gnolang/gno/gnovm/pkg/parser"
)

// ParsedContract holds the static AST summary extracted from a Gno source file.
type ParsedContract struct {
	PackageName  string
	Imports      []string
	Functions    []FunctionAST
	Declarations []GlobalVar
	SyntaxErrors []string
}

// FunctionAST holds extracted metadata, callees, and state mutations for a function or method.
type FunctionAST struct {
	Name       string
	Line       int
	EndLine    int
	Params     []string
	Returns    []string
	IsExported bool
	BodyText   string
	Calls      []string // normalized callee names, e.g. "std.PrevRealm", "Render"
	Mutates    []string // identifiers assigned/mutated in the body (excluding local-only variables)
}

// GlobalVar holds a package-level variable declaration.
type GlobalVar struct {
	Name string
	Line int
	Type string
}

// Parse parses Gno source code using gnolang/gno's parser without executing it.
func Parse(source string) (*ParsedContract, error) {
	if strings.TrimSpace(source) == "" {
		return nil, fmt.Errorf("syntax error at line 1: empty source code")
	}

	fset := token.NewFileSet()
	const mode = gnoparser.ParseComments | gnoparser.DeclarationErrors
	astFile, err := gnoparser.ParseFile(fset, "contract.gno", source, mode)
	if err != nil {
		return nil, formatParseError(err)
	}
	if astFile == nil || astFile.Name == nil {
		return nil, fmt.Errorf("syntax error at line 1: missing package declaration")
	}

	// Validate Gno AST translation via gnolang without executing any code.
	if _, gnoErr := (&gnolang.Machine{}).ParseFile("contract.gno", source); gnoErr != nil {
		return nil, formatParseError(gnoErr)
	}

	contract := &ParsedContract{
		PackageName: astFile.Name.Name,
	}

	importAliases := make(map[string]string)
	for _, imp := range astFile.Imports {
		importPath := strings.Trim(imp.Path.Value, `"`)
		contract.Imports = append(contract.Imports, importPath)
		alias := path.Base(importPath)
		if imp.Name != nil && imp.Name.Name != "" && imp.Name.Name != "_" && imp.Name.Name != "." {
			alias = imp.Name.Name
		}
		importAliases[alias] = path.Base(importPath)
	}

	for _, decl := range astFile.Decls {
		switch d := decl.(type) {
		case *ast.GenDecl:
			if d.Tok == token.VAR {
				contract.Declarations = append(contract.Declarations, extractGlobalVars(fset, source, d)...)
			}
		case *ast.FuncDecl:
			contract.Functions = append(contract.Functions, extractFunction(fset, source, d, importAliases))
		}
	}

	return contract, nil
}

func formatParseError(err error) error {
	if errList, ok := err.(scanner.ErrorList); ok && len(errList) > 0 {
		first := errList[0]
		return fmt.Errorf("syntax error at line %d, column %d: %s", first.Pos.Line, first.Pos.Column, first.Msg)
	}
	msg := err.Error()
	if strings.Contains(strings.ToLower(msg), "line") {
		return err
	}
	return fmt.Errorf("syntax error at line 1: %s", msg)
}

func extractGlobalVars(fset *token.FileSet, source string, decl *ast.GenDecl) []GlobalVar {
	var vars []GlobalVar
	for _, spec := range decl.Specs {
		vs, ok := spec.(*ast.ValueSpec)
		if !ok {
			continue
		}
		typeText := nodeText(fset, source, vs.Type)
		for _, ident := range vs.Names {
			if ident.Name == "_" {
				continue
			}
			vars = append(vars, GlobalVar{
				Name: ident.Name,
				Line: fset.Position(ident.Pos()).Line,
				Type: typeText,
			})
		}
	}
	return vars
}

func extractFunction(fset *token.FileSet, source string, fn *ast.FuncDecl, importAliases map[string]string) FunctionAST {
	fInfo := FunctionAST{
		Name:       fn.Name.Name,
		Line:       fset.Position(fn.Pos()).Line,
		EndLine:    fset.Position(fn.End()).Line,
		Params:     extractFieldList(fset, source, fn.Type.Params),
		Returns:    extractFieldList(fset, source, fn.Type.Results),
		IsExported: ast.IsExported(fn.Name.Name),
	}

	if fn.Body != nil {
		fInfo.BodyText = nodeText(fset, source, fn.Body)
		locals := collectLocalNames(fn)
		fInfo.Calls = extractCalls(fn.Body, importAliases)
		fInfo.Mutates = extractMutations(fn.Body, locals)
	}

	return fInfo
}

func extractFieldList(fset *token.FileSet, source string, fl *ast.FieldList) []string {
	if fl == nil {
		return nil
	}
	var out []string
	for _, field := range fl.List {
		typeText := nodeText(fset, source, field.Type)
		if len(field.Names) == 0 {
			out = append(out, typeText)
			continue
		}
		for _, name := range field.Names {
			out = append(out, name.Name+" "+typeText)
		}
	}
	return out
}

func collectLocalNames(fn *ast.FuncDecl) map[string]bool {
	locals := make(map[string]bool)
	addFieldNames := func(fl *ast.FieldList) {
		if fl == nil {
			return
		}
		for _, f := range fl.List {
			for _, n := range f.Names {
				if n.Name != "_" {
					locals[n.Name] = true
				}
			}
		}
	}
	addFieldNames(fn.Type.Params)
	addFieldNames(fn.Type.Results)

	if fn.Body == nil {
		return locals
	}

	ast.Inspect(fn.Body, func(n ast.Node) bool {
		switch stmt := n.(type) {
		case *ast.AssignStmt:
			if stmt.Tok == token.DEFINE {
				for _, lhs := range stmt.Lhs {
					if id, ok := lhs.(*ast.Ident); ok && id.Name != "_" {
						locals[id.Name] = true
					}
				}
			}
		case *ast.RangeStmt:
			if stmt.Tok == token.DEFINE {
				if id, ok := stmt.Key.(*ast.Ident); ok && id.Name != "_" {
					locals[id.Name] = true
				}
				if id, ok := stmt.Value.(*ast.Ident); ok && id.Name != "_" {
					locals[id.Name] = true
				}
			}
		case *ast.ValueSpec:
			for _, id := range stmt.Names {
				if id.Name != "_" {
					locals[id.Name] = true
				}
			}
		}
		return true
	})

	return locals
}

func extractCalls(body *ast.BlockStmt, importAliases map[string]string) []string {
	seen := make(map[string]bool)
	var calls []string

	addCall := func(name string) {
		if name == "" || seen[name] {
			return
		}
		seen[name] = true
		calls = append(calls, name)
	}

	ast.Inspect(body, func(n ast.Node) bool {
		call, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		addCall(normalizeCallee(call.Fun, importAliases))
		return true
	})

	return calls
}

func normalizeCallee(expr ast.Expr, importAliases map[string]string) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.SelectorExpr:
		left := normalizeCallee(e.X, importAliases)
		if left == "" {
			return e.Sel.Name
		}
		if pkg, ok := importAliases[left]; ok {
			left = pkg
		}
		return left + "." + e.Sel.Name
	case *ast.CallExpr:
		// Handle chained calls like std.PrevRealm().Addr() by resolving the inner call's name.
		return normalizeCallee(e.Fun, importAliases)
	default:
		return ""
	}
}

func extractMutations(body *ast.BlockStmt, locals map[string]bool) []string {
	seen := make(map[string]bool)
	var mutates []string

	addMutation := func(name string) {
		if name == "" || name == "_" || locals[name] || seen[name] {
			return
		}
		seen[name] = true
		mutates = append(mutates, name)
	}

	ast.Inspect(body, func(n ast.Node) bool {
		switch stmt := n.(type) {
		case *ast.AssignStmt:
			if stmt.Tok == token.DEFINE {
				return true
			}
			for _, lhs := range stmt.Lhs {
				addMutation(rootIdent(lhs))
			}
		case *ast.IncDecStmt:
			addMutation(rootIdent(stmt.X))
		case *ast.CallExpr:
			if id, ok := stmt.Fun.(*ast.Ident); ok && id.Name == "delete" && len(stmt.Args) > 0 {
				addMutation(rootIdent(stmt.Args[0]))
			}
		}
		return true
	})

	return mutates
}

func rootIdent(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.SelectorExpr:
		return rootIdent(e.X)
	case *ast.IndexExpr:
		return rootIdent(e.X)
	case *ast.StarExpr:
		return rootIdent(e.X)
	case *ast.ParenExpr:
		return rootIdent(e.X)
	default:
		return ""
	}
}

func nodeText(fset *token.FileSet, source string, node ast.Node) string {
	if node == nil || !node.Pos().IsValid() || !node.End().IsValid() {
		return ""
	}
	start := fset.Position(node.Pos()).Offset
	end := fset.Position(node.End()).Offset
	if start < 0 || end > len(source) || start >= end {
		return ""
	}
	return source[start:end]
}
