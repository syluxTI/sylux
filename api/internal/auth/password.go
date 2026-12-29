package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"golang.org/x/crypto/argon2"
)

const (
	Argon2id = "argon2id"
	Bcrypt   = "bcrypt"
)

const (
	MinMemoryKiB uint32 = 64 * 1024
	MinTime      uint32 = 2
	MinThreads   uint8  = 1
)

var (
	ErrEmptyHash            = errors.New("hash de senha ausente")
	ErrInvalidHashFormat    = errors.New("hash de senha fora do formato PHC esperado")
	ErrUnsupportedAlgorithm = errors.New("algoritmo de hash não suportado")
	ErrIncompatibleVersion  = errors.New("versão de argon2 incompatível")
	ErrWeakParams           = errors.New("parâmetros de argon2id abaixo do mínimo exigido")
	ErrEmptyPassword        = errors.New("senha vazia")
)

type Params struct {
	Memory     uint32
	Time       uint32
	Threads    uint8
	SaltLength uint32
	KeyLength  uint32
}

func DefaultParams() Params {
	return Params{
		Memory:     64 * 1024,
		Time:       3,
		Threads:    2,
		SaltLength: 16,
		KeyLength:  32,
	}
}

func (p Params) validate() error {
	if p.Memory < MinMemoryKiB || p.Time < MinTime || p.Threads < MinThreads {
		return ErrWeakParams
	}
	if p.SaltLength < 16 || p.KeyLength < 32 {
		return ErrWeakParams
	}
	return nil
}

type PHC struct {
	Params  Params
	Version int
	Salt    []byte
	Key     []byte
}

func Hash(senha string, params Params) (string, error) {
	if senha == "" {
		return "", ErrEmptyPassword
	}
	if err := params.validate(); err != nil {
		return "", err
	}
	salt := make([]byte, params.SaltLength)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("não foi possível gerar sal aleatório: %w", err)
	}
	key := argon2.IDKey([]byte(senha), salt, params.Time, params.Memory, params.Threads, params.KeyLength)
	return encodePHC(params, salt, key), nil
}

func GenerateAdminPasswordHash(senha string) (string, error) {
	return Hash(senha, DefaultParams())
}

func Verify(hashPHC, senha string) (bool, error) {
	parsed, err := ParsePHC(hashPHC)
	if err != nil {
		return false, err
	}
	derived := argon2.IDKey(
		[]byte(senha),
		parsed.Salt,
		parsed.Params.Time,
		parsed.Params.Memory,
		parsed.Params.Threads,
		uint32(len(parsed.Key)),
	)
	return subtle.ConstantTimeCompare(derived, parsed.Key) == 1, nil
}

func ParsePHC(hashPHC string) (PHC, error) {
	trimmed := strings.TrimSpace(hashPHC)
	if trimmed == "" {
		return PHC{}, ErrEmptyHash
	}
	parts := strings.Split(trimmed, "$")
	if len(parts) != 6 || parts[0] != "" {
		return PHC{}, ErrInvalidHashFormat
	}
	if parts[1] != Argon2id {
		return PHC{}, ErrUnsupportedAlgorithm
	}
	version, err := strconv.Atoi(strings.TrimPrefix(parts[2], "v="))
	if err != nil || !strings.HasPrefix(parts[2], "v=") {
		return PHC{}, ErrInvalidHashFormat
	}
	if version != argon2.Version {
		return PHC{}, ErrIncompatibleVersion
	}
	params, err := parseParams(parts[3])
	if err != nil {
		return PHC{}, err
	}
	salt, err := decodeSegment(parts[4])
	if err != nil {
		return PHC{}, err
	}
	key, err := decodeSegment(parts[5])
	if err != nil {
		return PHC{}, err
	}
	if len(salt) == 0 || len(key) == 0 {
		return PHC{}, ErrInvalidHashFormat
	}
	params.SaltLength = uint32(len(salt))
	params.KeyLength = uint32(len(key))
	return PHC{Params: params, Version: version, Salt: salt, Key: key}, nil
}

func AlgorithmOf(hashPHC string) string {
	trimmed := strings.TrimSpace(hashPHC)
	if trimmed == "" {
		return ""
	}
	if strings.HasPrefix(trimmed, "$"+Argon2id+"$") {
		return Argon2id
	}
	for _, prefix := range []string{"$2a$", "$2b$", "$2x$", "$2y$"} {
		if strings.HasPrefix(trimmed, prefix) {
			return Bcrypt
		}
	}
	return ""
}

var burnSalt = []byte{
	0x73, 0x79, 0x6c, 0x75, 0x78, 0x2d, 0x63, 0x6f,
	0x6e, 0x73, 0x74, 0x61, 0x6e, 0x74, 0x2d, 0x74,
}

func Burn(senha string) {
	params := DefaultParams()
	key := argon2.IDKey([]byte(senha), burnSalt, params.Time, params.Memory, params.Threads, params.KeyLength)
	subtle.ConstantTimeCompare(key, key)
}

func encodePHC(params Params, salt, key []byte) string {
	return fmt.Sprintf(
		"$%s$v=%d$m=%d,t=%d,p=%d$%s$%s",
		Argon2id,
		argon2.Version,
		params.Memory,
		params.Time,
		params.Threads,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key),
	)
}

func parseParams(segment string) (Params, error) {
	params := Params{}
	seen := 0
	for _, pair := range strings.Split(segment, ",") {
		name, raw, found := strings.Cut(pair, "=")
		if !found {
			return Params{}, ErrInvalidHashFormat
		}
		value, err := strconv.ParseUint(raw, 10, 32)
		if err != nil {
			return Params{}, ErrInvalidHashFormat
		}
		switch name {
		case "m":
			params.Memory = uint32(value)
			seen++
		case "t":
			params.Time = uint32(value)
			seen++
		case "p":
			if value == 0 || value > 255 {
				return Params{}, ErrInvalidHashFormat
			}
			params.Threads = uint8(value)
			seen++
		default:
			return Params{}, ErrInvalidHashFormat
		}
	}
	if seen != 3 {
		return Params{}, ErrInvalidHashFormat
	}
	if params.Memory == 0 || params.Time == 0 || params.Threads == 0 {
		return Params{}, ErrInvalidHashFormat
	}
	return params, nil
}

func decodeSegment(segment string) ([]byte, error) {
	decoded, err := base64.RawStdEncoding.DecodeString(segment)
	if err != nil {
		padded, padErr := base64.StdEncoding.DecodeString(segment)
		if padErr != nil {
			return nil, ErrInvalidHashFormat
		}
		return padded, nil
	}
	return decoded, nil
}
