package malformed

var count int

func Broken() int {
	if count > 0 {
		return count
	return 0
}
