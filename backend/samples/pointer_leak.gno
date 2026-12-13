package pointer_leak

import "std"

type Config struct {
	FeeBps int
	Admin  std.Address
}

var globalConfig = Config{
	FeeBps: 25,
}

func GetConfig() *Config {
	return &globalConfig
}

func Fee() int {
	return globalConfig.FeeBps
}
