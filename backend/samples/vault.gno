package vault

import "std"

var (
	owner   std.Address
	balance int64
)

func init() {
	owner = std.OriginCaller()
}

func SetOwner(newOwner std.Address) {
	owner = newOwner
}

func Deposit(amount int64) {
	if amount <= 0 {
		panic("invalid amount")
	}
	balance += amount
}

func GetOwner() std.Address {
	return owner
}
