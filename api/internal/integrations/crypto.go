package integrations

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"io"
	"os"
	"strings"

	"golang.org/x/crypto/hkdf"
)

const (
	keyLength    = 32
	nonceLength  = 12
	SecretKeyEnv = "SYLUX_SECRET_KEY"
)

var (
	ErrNoKeyMaterial = errors.New("integrations: nenhum material de chave disponível para cifrar segredos")
	ErrSecretCorrupt = errors.New("integrations: segredo armazenado está corrompido")
	hkdfSalt         = []byte("sylux.integration.secrets.v1")
	hkdfInfo         = []byte("aes-256-gcm/integration-secret")
)

type Cipher struct {
	aead cipher.AEAD
}

func NewCipherFromEnv(sessionSecret string) (*Cipher, error) {
	return NewCipher(sessionSecret, strings.TrimSpace(os.Getenv(SecretKeyEnv)))
}

func NewCipher(sessionSecret, secretKey string) (*Cipher, error) {
	material := secretKey
	if material == "" {
		material = sessionSecret
	}
	if material == "" {
		return nil, ErrNoKeyMaterial
	}

	derived := make([]byte, keyLength)
	reader := hkdf.New(sha256.New, []byte(material), hkdfSalt, hkdfInfo)
	if _, err := io.ReadFull(reader, derived); err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(derived)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Cipher{aead: aead}, nil
}

func (c *Cipher) Seal(integrationID, key, plaintext string) ([]byte, error) {
	nonce := make([]byte, nonceLength)
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	sealed := c.aead.Seal(nil, nonce, []byte(plaintext), aad(integrationID, key))
	return append(nonce, sealed...), nil
}

func (c *Cipher) Open(integrationID, key string, payload []byte) (string, error) {
	if len(payload) <= nonceLength {
		return "", ErrSecretCorrupt
	}
	opened, err := c.aead.Open(nil, payload[:nonceLength], payload[nonceLength:], aad(integrationID, key))
	if err != nil {
		return "", ErrSecretCorrupt
	}
	return string(opened), nil
}

func aad(integrationID, key string) []byte {
	return []byte(integrationID + "/" + key)
}
