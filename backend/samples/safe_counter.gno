package safe_counter

import (
	"std"
	"strconv"
)

var (
	owner std.Address
	count int64
)

func init() {
	owner = std.OriginCaller()
}

func Increment() int64 {
	caller := std.PrevRealm().Addr()
	if caller != owner {
		panic("unauthorized caller")
	}
	count++
	return count
}

func GetCount() int64 {
	return count
}

func Render(path string) string {
	return "Counter: " + strconv.FormatInt(count, 10)
}
