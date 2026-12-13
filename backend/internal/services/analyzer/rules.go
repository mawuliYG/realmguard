package analyzer

import (
	"fmt"
	"go/ast"
	"go/token"
	"path"
	"strings"

	gnoparser "github.com/gnolang/gno/gnovm/pkg/parser"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

const (
	findingSourceStatic = "static"

	severityCritical      = "Critical"
	severityHigh          = "High"
	severityMedium        = "Medium"
	severityLow           = "Low"
	severityInformational = "Informational"

	confidenceHigh   = "High"
	confidenceMedium = "Medium"
	confidenceLow    = "Low"
)

// Rule defines a single static security check executed against a parsed Gno contract.
type Rule interface {
	ID() string
	Name() string
	Run(contract *parser.ParsedContract, source string) []models.Finding
}

// allRules returns the ordered list of built-in RealmGuard static rules.
func allRules() []Rule {
	return []Rule{
		missingCallerCheckRule{},
		mutableStateExposureRule{},
		unsafeImportRule{},
		unboundedLoopRule{},
		renderInputInjectionRule{},
		isUserCallMisuseRule{},
	}
}

// sourceContext holds optional parsed AST details and source lines for exact line/evidence lookup.
type sourceContext struct {
	source        string
	lines         []string
	fset          *token.FileSet
	astFile       *ast.File
	importAliases map[string]string
	funcsByKey    map[string]*ast.FuncDecl
}

func newSourceContext(source string) *sourceContext {
	ctx := &sourceContext{
		source:        source,
		lines:         strings.Split(source, "\n"),
		importAliases: make(map[string]string),
		funcsByKey:    make(map[string]*ast.FuncDecl),
	}
	if strings.TrimSpace(source) == "" {
		return ctx
	}

	fset := token.NewFileSet()
	const mode = gnoparser.ParseComments | gnoparser.DeclarationErrors
	astFile, err := gnoparser.ParseFile(fset, "contract.gno", source, mode)
	if err != nil || astFile == nil {
		return ctx
	}

	ctx.fset = fset
	ctx.astFile = astFile
	for _, imp := range astFile.Imports {
		importPath := strings.Trim(imp.Path.Value, `"`)
		alias := path.Base(importPath)
		if imp.Name != nil && imp.Name.Name != "" && imp.Name.Name != "_" && imp.Name.Name != "." {
			alias = imp.Name.Name
		}
		ctx.importAliases[alias] = path.Base(importPath)
	}
	for _, decl := range astFile.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Name == nil {
			continue
		}
		line := fset.Position(fn.Pos()).Line
		ctx.funcsByKey[funcKey(fn.Name.Name, line)] = fn
		if _, exists := ctx.funcsByKey[fn.Name.Name]; !exists {
			ctx.funcsByKey[fn.Name.Name] = fn
		}
	}
	return ctx
}

func funcKey(name string, line int) string {
	return fmt.Sprintf("%s:%d", name, line)
}

func (c *sourceContext) funcDecl(fn parser.FunctionAST) *ast.FuncDecl {
	if decl, ok := c.funcsByKey[funcKey(fn.Name, fn.Line)]; ok {
		return decl
	}
	return c.funcsByKey[fn.Name]
}

func (c *sourceContext) trimmedLine(line int) string {
	if line < 1 || line > len(c.lines) {
		return ""
	}
	return strings.TrimSpace(c.lines[line-1])
}

func (c *sourceContext) nodeEvidence(node ast.Node, fallbackLine int) (int, string) {
	if node != nil && c.fset != nil && node.Pos().IsValid() && node.End().IsValid() {
		startPos := c.fset.Position(node.Pos())
		endPos := c.fset.Position(node.End())
		if startPos.Line == endPos.Line && startPos.Offset >= 0 && endPos.Offset <= len(c.source) && startPos.Offset < endPos.Offset {
			snippet := strings.TrimSpace(c.source[startPos.Offset:endPos.Offset])
			if snippet != "" {
				return startPos.Line, snippet
			}
		}
		if lineText := c.trimmedLine(startPos.Line); lineText != "" {
			return startPos.Line, lineText
		}
	}
	if lineText := c.trimmedLine(fallbackLine); lineText != "" {
		return fallbackLine, lineText
	}
	return fallbackLine, ""
}

func fallbackEvidence(fn parser.FunctionAST, ctx *sourceContext) string {
	if text := ctx.trimmedLine(fn.Line); text != "" {
		return text
	}
	if text := strings.TrimSpace(fn.BodyText); text != "" {
		return text
	}
	return fn.Name
}

func declarationNameSet(contract *parser.ParsedContract) map[string]bool {
	set := make(map[string]bool, len(contract.Declarations))
	for _, d := range contract.Declarations {
		if d.Name != "" {
			set[d.Name] = true
		}
	}
	return set
}

func paramInfo(fn parser.FunctionAST) (names map[string]bool, types map[string]string) {
	names = make(map[string]bool, len(fn.Params))
	types = make(map[string]string, len(fn.Params))
	for _, p := range fn.Params {
		fields := strings.Fields(p)
		if len(fields) >= 2 {
			names[fields[0]] = true
			types[fields[0]] = strings.Join(fields[1:], " ")
		}
	}
	return names, types
}

func hasCallerIdentityCall(calls []string) bool {
	for _, call := range calls {
		switch call {
		case "std.PrevRealm", "std.PreviousRealm", "std.OriginCaller", "std.AssertOriginCall",
			"runtime.PreviousRealm", "runtime.CurrentRealm", "runtime.OriginCaller", "runtime.AssertOriginCall":
			return true
		}
	}
	return false
}

func hasPrevRealmCall(calls []string) bool {
	for _, call := range calls {
		switch call {
		case "std.PrevRealm", "std.PreviousRealm", "runtime.PreviousRealm":
			return true
		}
	}
	return false
}

func hasCall(calls []string, target string) bool {
	for _, call := range calls {
		if call == target {
			return true
		}
	}
	return false
}

// =============================================================================
// RG-001: Missing Caller Check
//
// Rationale:
// Exported Gno realm functions that mutate package-level state without
// verifying caller identity via std.PrevRealm(), std.PreviousRealm(), or
// std.OriginCaller() allow any external user or realm to trigger privileged
// state changes. See https://docs.gno.land/resources/gno-security/ for Gno's
// caller-authentication model (PrevRealm vs OriginCaller).
// =============================================================================

type missingCallerCheckRule struct{}

func (missingCallerCheckRule) ID() string   { return "RG-001" }
func (missingCallerCheckRule) Name() string { return "Missing Caller Check" }

func (r missingCallerCheckRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil {
		return nil
	}
	ctx := newSourceContext(source)
	var findings []models.Finding

	for _, fn := range contract.Functions {
		if !fn.IsExported || len(fn.Mutates) == 0 {
			continue
		}
		if hasCallerIdentityCall(fn.Calls) {
			continue
		}

		evidence := fallbackEvidence(fn, ctx)
		findings = append(findings, models.Finding{
			Title:          r.Name(),
			Severity:       severityHigh,
			Source:         findingSourceStatic,
			Line:           fn.Line,
			Function:       fn.Name,
			Evidence:       evidence,
			Explanation:    fmt.Sprintf("Exported function %s mutates realm state (%s) without checking the caller with std.PrevRealm, std.PreviousRealm, or std.OriginCaller.", fn.Name, strings.Join(fn.Mutates, ", ")),
			Recommendation: "Verify the caller identity using std.PrevRealm().Addr() (or std.PreviousRealm().Addr()) and enforce authorization before mutating state.",
			Confidence:     confidenceMedium,
		})
	}
	return findings
}

// =============================================================================
// RG-002: Mutable State Exposure
//
// Rationale:
// Returning a pointer or reference to package-level realm state lets callers
// bypass access control and invariants by mutating internal storage directly.
// Always return copies or read-only views from exported realm functions.
// Reference: https://docs.gno.land/resources/gno-security/
// =============================================================================

type mutableStateExposureRule struct{}

func (mutableStateExposureRule) ID() string   { return "RG-002" }
func (mutableStateExposureRule) Name() string { return "Mutable State Exposure" }

func (r mutableStateExposureRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil || len(contract.Declarations) == 0 {
		return nil
	}
	ctx := newSourceContext(source)
	globals := declarationNameSet(contract)
	var findings []models.Finding

	for _, fn := range contract.Functions {
		if !returnsPointerOrRef(fn.Returns) {
			continue
		}

		line, evidence, globalName := findReturnedGlobal(fn, globals, ctx)
		if globalName == "" {
			continue
		}

		findings = append(findings, models.Finding{
			Title:          r.Name(),
			Severity:       severityMedium,
			Source:         findingSourceStatic,
			Line:           line,
			Function:       fn.Name,
			Evidence:       evidence,
			Explanation:    fmt.Sprintf("Function %s returns a pointer or reference to package-level state variable %q, exposing internal realm state to external mutation.", fn.Name, globalName),
			Recommendation: "Return a value copy or specific primitive fields instead of a pointer or reference to package-level state.",
			Confidence:     confidenceMedium,
		})
	}
	return findings
}

func returnsPointerOrRef(returns []string) bool {
	for _, ret := range returns {
		if strings.Contains(ret, "*") || strings.Contains(ret, "&") {
			return true
		}
	}
	return false
}

func findReturnedGlobal(fn parser.FunctionAST, globals map[string]bool, ctx *sourceContext) (int, string, string) {
	decl := ctx.funcDecl(fn)
	if decl != nil && decl.Body != nil {
		var matchedStmt *ast.ReturnStmt
		var matchedGlobal string
		ast.Inspect(decl.Body, func(n ast.Node) bool {
			if matchedStmt != nil {
				return false
			}
			// Do not descend into nested function literals that return from an inner scope.
			if _, isFuncLit := n.(*ast.FuncLit); isFuncLit {
				return false
			}
			ret, ok := n.(*ast.ReturnStmt)
			if !ok {
				return true
			}
			for _, expr := range ret.Results {
				if name := exprRefersToGlobal(expr, globals); name != "" {
					matchedStmt = ret
					matchedGlobal = name
					return false
				}
			}
			return true
		})
		if matchedStmt != nil {
			line, evidence := ctx.nodeEvidence(matchedStmt, fn.Line)
			return line, evidence, matchedGlobal
		}
		return 0, "", ""
	}

	// Fallback if AST for source is unavailable.
	for name := range globals {
		if containsReturnIdent(fn.BodyText, name) {
			return fn.Line, fallbackEvidence(fn, ctx), name
		}
	}
	return 0, "", ""
}

func exprRefersToGlobal(expr ast.Expr, globals map[string]bool) string {
	switch e := expr.(type) {
	case *ast.Ident:
		if globals[e.Name] {
			return e.Name
		}
	case *ast.UnaryExpr:
		if e.Op == token.AND {
			return exprRefersToGlobal(e.X, globals)
		}
	case *ast.ParenExpr:
		return exprRefersToGlobal(e.X, globals)
	case *ast.SelectorExpr:
		return exprRefersToGlobal(e.X, globals)
	case *ast.IndexExpr:
		return exprRefersToGlobal(e.X, globals)
	case *ast.StarExpr:
		return exprRefersToGlobal(e.X, globals)
	}
	return ""
}

func containsReturnIdent(body, ident string) bool {
	for _, line := range strings.Split(body, "\n") {
		trimmed := strings.TrimSpace(line)
		if !strings.HasPrefix(trimmed, "return") {
			continue
		}
		if strings.Contains(trimmed, "&"+ident) || strings.Contains(trimmed, " "+ident) {
			return true
		}
	}
	return false
}

// =============================================================================
// RG-003: Unsafe Import
//
// Rationale:
// The Go "unsafe" package bypasses type safety, memory safety, and GnoVM
// determinism guarantees. Importing or invoking unsafe primitives in a Gno
// realm can lead to undefined behavior or rejected/compromised execution.
// Reference: https://docs.gno.land/resources/gno-security/
// =============================================================================

type unsafeImportRule struct{}

func (unsafeImportRule) ID() string   { return "RG-003" }
func (unsafeImportRule) Name() string { return "Unsafe Import" }

func (r unsafeImportRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil {
		return nil
	}
	ctx := newSourceContext(source)
	var findings []models.Finding

	// First detect functions making explicit unsafe.* calls for precise function/line attribution.
	for _, fn := range contract.Functions {
		unsafeCall := firstUnsafeCall(fn.Calls)
		if unsafeCall == "" {
			continue
		}
		line, evidence := findCallLineAndEvidence(fn, "unsafe", ctx)
		findings = append(findings, models.Finding{
			Title:          r.Name(),
			Severity:       severityHigh,
			Source:         findingSourceStatic,
			Line:           line,
			Function:       fn.Name,
			Evidence:       evidence,
			Explanation:    fmt.Sprintf("Function %s invokes %s, bypassing type and memory safety guarantees in the Gno realm.", fn.Name, unsafeCall),
			Recommendation: "Remove the unsafe import and unsafe operations; use safe typed Gno/Go abstractions instead.",
			Confidence:     confidenceHigh,
		})
	}

	// If no function call was flagged (e.g., blank import `_ "unsafe"` or path containing "unsafe"),
	// report the unsafe import directly.
	if len(findings) == 0 {
		for _, imp := range contract.Imports {
			if imp == "unsafe" || strings.Contains(imp, "unsafe") {
				line, evidence := findImportLineAndEvidence(imp, ctx)
				findings = append(findings, models.Finding{
					Title:          r.Name(),
					Severity:       severityHigh,
					Source:         findingSourceStatic,
					Line:           line,
					Function:       "",
					Evidence:       evidence,
					Explanation:    fmt.Sprintf("Contract imports %q, which introduces unsafe primitives that violate Gno determinism and memory-safety boundaries.", imp),
					Recommendation: "Remove the unsafe import from the realm and replace any dependent logic with safe Gno primitives.",
					Confidence:     confidenceHigh,
				})
			}
		}
	}

	return findings
}

func firstUnsafeCall(calls []string) string {
	for _, call := range calls {
		if strings.HasPrefix(call, "unsafe.") {
			return call
		}
	}
	return ""
}

func findCallLineAndEvidence(fn parser.FunctionAST, pkgPrefix string, ctx *sourceContext) (int, string) {
	decl := ctx.funcDecl(fn)
	if decl != nil && decl.Body != nil {
		var matched *ast.CallExpr
		ast.Inspect(decl.Body, func(n ast.Node) bool {
			if matched != nil {
				return false
			}
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			id, ok := sel.X.(*ast.Ident)
			if !ok {
				return true
			}
			pkg := id.Name
			if resolved, exists := ctx.importAliases[pkg]; exists {
				pkg = resolved
			}
			if pkg == pkgPrefix {
				matched = call
				return false
			}
			return true
		})
		if matched != nil {
			return ctx.nodeEvidence(matched, fn.Line)
		}
	}
	return fn.Line, fallbackEvidence(fn, ctx)
}

func findImportLineAndEvidence(importPath string, ctx *sourceContext) (int, string) {
	if ctx.astFile != nil && ctx.fset != nil {
		for _, imp := range ctx.astFile.Imports {
			if strings.Trim(imp.Path.Value, `"`) == importPath {
				return ctx.nodeEvidence(imp, 1)
			}
		}
	}
	for i, line := range ctx.lines {
		if strings.Contains(line, `"`+importPath+`"`) {
			return i + 1, strings.TrimSpace(line)
		}
	}
	return 1, importPath
}

// =============================================================================
// RG-004: Unbounded Loop
//
// Rationale:
// Iterating over an unbounded slice/map parameter or growing package-level
// collection without a numeric cap can exhaust block gas limits and cause
// denial-of-service in Gno realms. Paginate or enforce explicit upper bounds.
// Reference: https://docs.gno.land/resources/gno-security/
// =============================================================================

type unboundedLoopRule struct{}

func (unboundedLoopRule) ID() string   { return "RG-004" }
func (unboundedLoopRule) Name() string { return "Unbounded Loop" }

func (r unboundedLoopRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil {
		return nil
	}
	ctx := newSourceContext(source)
	globals := declarationNameSet(contract)
	globalTypes := make(map[string]string, len(contract.Declarations))
	for _, d := range contract.Declarations {
		globalTypes[d.Name] = d.Type
	}

	var findings []models.Finding
	for _, fn := range contract.Functions {
		decl := ctx.funcDecl(fn)
		if decl == nil || decl.Body == nil {
			continue
		}
		pNames, pTypes := paramInfo(fn)

		isTargetCollection := func(ident string) bool {
			if ident == "" {
				return false
			}
			if pNames[ident] {
				return isSliceOrMapType(pTypes[ident])
			}
			if globals[ident] {
				return isSliceOrMapType(globalTypes[ident])
			}
			return false
		}

		var loopFindings []models.Finding
		ast.Inspect(decl.Body, func(n ast.Node) bool {
			switch stmt := n.(type) {
			case *ast.RangeStmt:
				target := rootExprIdent(stmt.X)
				if !isTargetCollection(target) {
					return true
				}
				if hasNumericBoundInBody(stmt.Body) || hasPreLoopLenGuard(decl.Body, stmt.Pos(), target) {
					return true
				}
				line, evidence := ctx.nodeEvidence(stmt, fn.Line)
				loopFindings = append(loopFindings, r.buildFinding(fn.Name, line, evidence, target))
			case *ast.ForStmt:
				target := lenArgInCond(stmt.Cond, isTargetCollection)
				if target == "" {
					return true
				}
				if hasNumericCapInCond(stmt.Cond) || hasNumericBoundInBody(stmt.Body) || hasPreLoopLenGuard(decl.Body, stmt.Pos(), target) {
					return true
				}
				line, evidence := ctx.nodeEvidence(stmt, fn.Line)
				loopFindings = append(loopFindings, r.buildFinding(fn.Name, line, evidence, target))
			}
			return true
		})

		findings = append(findings, loopFindings...)
	}

	return findings
}

func (r unboundedLoopRule) buildFinding(fnName string, line int, evidence, target string) models.Finding {
	return models.Finding{
		Title:          r.Name(),
		Severity:       severityMedium,
		Source:         findingSourceStatic,
		Line:           line,
		Function:       fnName,
		Evidence:       evidence,
		Explanation:    fmt.Sprintf("Function %s loops over %q without an explicit numeric bound check, risking excessive gas consumption as the collection grows.", fnName, target),
		Recommendation: "Enforce a maximum iteration limit (e.g., check len(...) before looping or paginate with offset/limit).",
		Confidence:     confidenceLow,
	}
}

func isSliceOrMapType(typ string) bool {
	t := strings.TrimSpace(typ)
	if t == "" {
		// Inferred global declaration (e.g., `var items = []string{}`) - allow range/len match.
		return true
	}
	return strings.HasPrefix(t, "[]") || strings.HasPrefix(t, "map[")
}

func rootExprIdent(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.ParenExpr:
		return rootExprIdent(e.X)
	case *ast.StarExpr:
		return rootExprIdent(e.X)
	default:
		return ""
	}
}

func lenArgInCond(cond ast.Expr, match func(string) bool) string {
	if cond == nil {
		return ""
	}
	var found string
	ast.Inspect(cond, func(n ast.Node) bool {
		if found != "" {
			return false
		}
		call, ok := n.(*ast.CallExpr)
		if !ok || len(call.Args) != 1 {
			return true
		}
		id, ok := call.Fun.(*ast.Ident)
		if !ok || id.Name != "len" {
			return true
		}
		target := rootExprIdent(call.Args[0])
		if match(target) {
			found = target
			return false
		}
		return true
	})
	return found
}

func hasNumericCapInCond(cond ast.Expr) bool {
	bin, ok := cond.(*ast.BinaryExpr)
	if !ok {
		return false
	}
	if bin.Op == token.LAND {
		return !containsLenCall(bin.X) && isComparisonExpr(bin.X) ||
			!containsLenCall(bin.Y) && isComparisonExpr(bin.Y)
	}
	return false
}

func containsLenCall(expr ast.Expr) bool {
	found := false
	ast.Inspect(expr, func(n ast.Node) bool {
		call, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		if id, ok := call.Fun.(*ast.Ident); ok && id.Name == "len" {
			found = true
			return false
		}
		return true
	})
	return found
}

func isComparisonExpr(expr ast.Expr) bool {
	bin, ok := expr.(*ast.BinaryExpr)
	if !ok {
		return false
	}
	switch bin.Op {
	case token.LSS, token.LEQ, token.GTR, token.GEQ:
		return true
	default:
		return false
	}
}

func hasNumericBoundInBody(body *ast.BlockStmt) bool {
	if body == nil {
		return false
	}
	bounded := false
	ast.Inspect(body, func(n ast.Node) bool {
		if bounded {
			return false
		}
		ifStmt, ok := n.(*ast.IfStmt)
		if !ok || !isComparisonExpr(ifStmt.Cond) {
			return true
		}
		if containsBreakOrReturn(ifStmt.Body) {
			bounded = true
			return false
		}
		return true
	})
	return bounded
}

func hasPreLoopLenGuard(body *ast.BlockStmt, loopPos token.Pos, target string) bool {
	if body == nil {
		return false
	}
	guarded := false
	for _, stmt := range body.List {
		if stmt.Pos() >= loopPos {
			break
		}
		ifStmt, ok := stmt.(*ast.IfStmt)
		if !ok {
			continue
		}
		if lenArgInCond(ifStmt.Cond, func(s string) bool { return s == target }) != "" && containsAbortOrReturn(ifStmt.Body) {
			guarded = true
			break
		}
	}
	return guarded
}

func containsBreakOrReturn(block *ast.BlockStmt) bool {
	if block == nil {
		return false
	}
	found := false
	ast.Inspect(block, func(n ast.Node) bool {
		switch s := n.(type) {
		case *ast.BranchStmt:
			if s.Tok == token.BREAK {
				found = true
				return false
			}
		case *ast.ReturnStmt:
			found = true
			return false
		}
		return true
	})
	return found
}

func containsAbortOrReturn(block *ast.BlockStmt) bool {
	if block == nil {
		return false
	}
	found := false
	ast.Inspect(block, func(n ast.Node) bool {
		switch s := n.(type) {
		case *ast.ReturnStmt:
			found = true
			return false
		case *ast.CallExpr:
			if id, ok := s.Fun.(*ast.Ident); ok && id.Name == "panic" {
				found = true
				return false
			}
		}
		return true
	})
	return found
}

// =============================================================================
// RG-005: Render Input Injection
//
// Rationale:
// Gno realms expose Render(path string) string to render Markdown/HTML in
// gnoweb. Interpolating or concatenating unescaped path parameters or
// user-controlled values into rendered output enables Markdown/HTML injection.
// Reference: https://docs.gno.land/resources/gno-security/
// =============================================================================

type renderInputInjectionRule struct{}

func (renderInputInjectionRule) ID() string   { return "RG-005" }
func (renderInputInjectionRule) Name() string { return "Render Input Injection" }

func (r renderInputInjectionRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil {
		return nil
	}
	ctx := newSourceContext(source)
	var findings []models.Finding

	for _, fn := range contract.Functions {
		isRender := fn.Name == "Render"
		callsRender := hasCall(fn.Calls, "Render")
		if !isRender && !callsRender {
			continue
		}

		decl := ctx.funcDecl(fn)
		if decl == nil || decl.Body == nil {
			continue
		}

		tainted := collectTaintedLocals(contract, fn, decl.Body)
		if len(tainted) == 0 {
			continue
		}

		line, evidence := findRenderInjection(decl.Body, isRender, tainted, ctx)
		if line == 0 {
			continue
		}

		findings = append(findings, models.Finding{
			Title:          r.Name(),
			Severity:       severityMedium,
			Source:         findingSourceStatic,
			Line:           line,
			Function:       fn.Name,
			Evidence:       evidence,
			Explanation:    fmt.Sprintf("Function %s builds rendered output using an unescaped parameter or user-controlled value via string concatenation or formatting.", fn.Name),
			Recommendation: "Sanitize or validate user-controlled inputs (or use fixed route matching / html.EscapeString / strconv formatting) before including them in Render output.",
			Confidence:     confidenceLow,
		})
	}

	return findings
}

func collectTaintedLocals(contract *parser.ParsedContract, fn parser.FunctionAST, body *ast.BlockStmt) map[string]bool {
	tainted, _ := paramInfo(fn)

	// Include package-level string-like globals that are mutated by contract functions.
	mutatedGlobals := make(map[string]bool)
	for _, f := range contract.Functions {
		for _, m := range f.Mutates {
			mutatedGlobals[m] = true
		}
	}
	for _, d := range contract.Declarations {
		if mutatedGlobals[d.Name] && (d.Type == "" || d.Type == "string") {
			tainted[d.Name] = true
		}
	}

	if len(tainted) == 0 {
		return tainted
	}

	// Propagate taint through simple local assignments inside the function body.
	ast.Inspect(body, func(n ast.Node) bool {
		assign, ok := n.(*ast.AssignStmt)
		if !ok {
			return true
		}
		for i, rhs := range assign.Rhs {
			if i >= len(assign.Lhs) {
				break
			}
			id, ok := assign.Lhs[i].(*ast.Ident)
			if !ok || id.Name == "_" {
				continue
			}
			if exprHasTaintedInput(rhs, tainted, nil) {
				tainted[id.Name] = true
			}
		}
		return true
	})

	return tainted
}

func findRenderInjection(body *ast.BlockStmt, isRender bool, tainted map[string]bool, ctx *sourceContext) (int, string) {
	var matchedNode ast.Node
	ast.Inspect(body, func(n ast.Node) bool {
		if matchedNode != nil {
			return false
		}
		switch node := n.(type) {
		case *ast.CallExpr:
			if isRenderCall(node) {
				for _, arg := range node.Args {
					if isUnescapedConcatOrFormat(arg, tainted, ctx.importAliases) {
						matchedNode = node
						return false
					}
				}
			}
			if isRender && isFmtFormatCall(node, ctx.importAliases) {
				for _, arg := range node.Args[1:] {
					if exprHasTaintedInput(arg, tainted, ctx.importAliases) {
						matchedNode = node
						return false
					}
				}
			}
		case *ast.BinaryExpr:
			if isRender && node.Op == token.ADD && exprHasTaintedInput(node, tainted, ctx.importAliases) {
				matchedNode = node
				return false
			}
		}
		return true
	})

	if matchedNode == nil {
		return 0, ""
	}
	return ctx.nodeEvidence(matchedNode, 1)
}

func isRenderCall(call *ast.CallExpr) bool {
	id, ok := call.Fun.(*ast.Ident)
	return ok && id.Name == "Render"
}

func isFmtFormatCall(call *ast.CallExpr, aliases map[string]string) bool {
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok || len(call.Args) < 2 {
		return false
	}
	pkgIdent, ok := sel.X.(*ast.Ident)
	if !ok {
		return false
	}
	pkg := pkgIdent.Name
	if resolved, exists := aliases[pkg]; exists {
		pkg = resolved
	}
	return pkg == "fmt" && (sel.Sel.Name == "Sprintf" || sel.Sel.Name == "Sprint")
}

func isUnescapedConcatOrFormat(expr ast.Expr, tainted map[string]bool, aliases map[string]string) bool {
	switch e := expr.(type) {
	case *ast.BinaryExpr:
		return e.Op == token.ADD && exprHasTaintedInput(e, tainted, aliases)
	case *ast.CallExpr:
		if isFmtFormatCall(e, aliases) {
			for _, arg := range e.Args[1:] {
				if exprHasTaintedInput(arg, tainted, aliases) {
					return true
				}
			}
		}
	}
	return false
}

func exprHasTaintedInput(expr ast.Expr, tainted map[string]bool, aliases map[string]string) bool {
	if expr == nil {
		return false
	}
	found := false
	ast.Inspect(expr, func(n ast.Node) bool {
		if found {
			return false
		}
		if call, ok := n.(*ast.CallExpr); ok && isSanitizingCall(call, aliases) {
			return false
		}
		if id, ok := n.(*ast.Ident); ok && tainted[id.Name] {
			found = true
			return false
		}
		return true
	})
	return found
}

func isSanitizingCall(call *ast.CallExpr, aliases map[string]string) bool {
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok {
		return false
	}
	name := sel.Sel.Name
	if strings.Contains(name, "Escape") || strings.Contains(name, "Sanitize") {
		return true
	}
	if pkgIdent, ok := sel.X.(*ast.Ident); ok {
		pkg := pkgIdent.Name
		if resolved, exists := aliases[pkg]; exists {
			pkg = resolved
		}
		if pkg == "strconv" {
			return true
		}
	}
	return false
}

// =============================================================================
// RG-006: IsUserCall Misuse
//
// Rationale:
// std.IsUserCall() only checks whether the immediate caller is a user account
// rather than a contract; it does not authenticate which user is calling and
// breaks realm composability when used as an authority check. Use
// std.PrevRealm() / std.PreviousRealm() for caller authentication.
// Reference: https://docs.gno.land/resources/gno-security/
// =============================================================================

type isUserCallMisuseRule struct{}

func (isUserCallMisuseRule) ID() string   { return "RG-006" }
func (isUserCallMisuseRule) Name() string { return "IsUserCall Misuse" }

func (r isUserCallMisuseRule) Run(contract *parser.ParsedContract, source string) []models.Finding {
	if contract == nil {
		return nil
	}
	ctx := newSourceContext(source)
	var findings []models.Finding

	for _, fn := range contract.Functions {
		if !hasCall(fn.Calls, "std.IsUserCall") {
			continue
		}
		if hasPrevRealmCall(fn.Calls) {
			continue
		}

		decl := ctx.funcDecl(fn)
		isExportedMutator := fn.IsExported && len(fn.Mutates) > 0
		if !isExportedMutator && !usesIsUserCallForAuthority(decl, ctx.importAliases) {
			continue
		}

		line, evidence := findIsUserCallLineAndEvidence(fn, decl, ctx)
		findings = append(findings, models.Finding{
			Title:          r.Name(),
			Severity:       severityLow,
			Source:         findingSourceStatic,
			Line:           line,
			Function:       fn.Name,
			Evidence:       evidence,
			Explanation:    fmt.Sprintf("Function %s relies on std.IsUserCall() without verifying caller identity via std.PrevRealm() or std.PreviousRealm().", fn.Name),
			Recommendation: "Use std.PrevRealm().Addr() (or std.PreviousRealm().Addr()) to authenticate callers instead of relying solely on std.IsUserCall().",
			Confidence:     confidenceLow,
		})
	}

	return findings
}

func usesIsUserCallForAuthority(decl *ast.FuncDecl, aliases map[string]string) bool {
	if decl == nil || decl.Body == nil {
		return false
	}
	found := false
	ast.Inspect(decl.Body, func(n ast.Node) bool {
		if found {
			return false
		}
		ifStmt, ok := n.(*ast.IfStmt)
		if !ok {
			return true
		}
		if exprContainsSelectorCall(ifStmt.Cond, "std", "IsUserCall", aliases) && containsAbortOrReturn(ifStmt.Body) {
			found = true
			return false
		}
		return true
	})
	return found
}

func findIsUserCallLineAndEvidence(fn parser.FunctionAST, decl *ast.FuncDecl, ctx *sourceContext) (int, string) {
	if decl != nil && decl.Body != nil {
		var matched ast.Node
		ast.Inspect(decl.Body, func(n ast.Node) bool {
			if matched != nil {
				return false
			}
			if call, ok := n.(*ast.CallExpr); ok && exprContainsSelectorCall(call, "std", "IsUserCall", ctx.importAliases) {
				matched = call
				return false
			}
			return true
		})
		if matched != nil {
			return ctx.nodeEvidence(matched, fn.Line)
		}
	}
	return fn.Line, fallbackEvidence(fn, ctx)
}

func exprContainsSelectorCall(expr ast.Expr, pkgName, fnName string, aliases map[string]string) bool {
	if expr == nil {
		return false
	}
	found := false
	ast.Inspect(expr, func(n ast.Node) bool {
		if found {
			return false
		}
		call, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		sel, ok := call.Fun.(*ast.SelectorExpr)
		if !ok || sel.Sel.Name != fnName {
			return true
		}
		if id, ok := sel.X.(*ast.Ident); ok {
			pkg := id.Name
			if resolved, exists := aliases[pkg]; exists {
				pkg = resolved
			}
			if pkg == pkgName {
				found = true
				return false
			}
		}
		return true
	})
	return found
}
