package integrations

const (
	storeColumn      = "column"
	storeSecret      = "secret"
	storeEnvironment = "environment"
)

const (
	KeyBaseURL     = "baseUrl"
	KeyAPIToken    = "apiToken"
	KeyDatabaseURL = "databaseUrl"
	KeyRedisURL    = "redisUrl"
)

type SettingSpec struct {
	Key      string
	Label    string
	Kind     string
	Required bool
	Hint     string
	Storage  string
}

type CatalogEntry struct {
	ID       string
	Name     string
	Kind     string
	Settings []SettingSpec
}

var catalog = []CatalogEntry{
	{
		ID:   IDAquiles,
		Name: "Aquiles",
		Kind: KindProduct,
		Settings: []SettingSpec{
			{
				Key:      KeyBaseURL,
				Label:    "Endereço da API",
				Kind:     SettingURL,
				Required: true,
				Hint:     "Raiz HTTPS da API do AquilesCRM.",
				Storage:  storeColumn,
			},
			{
				Key:      KeyAPIToken,
				Label:    "Token de acesso",
				Kind:     SettingSecret,
				Required: true,
				Hint:     "Token enviado no cabeçalho Authorization. Gravado cifrado e nunca devolvido.",
				Storage:  storeSecret,
			},
		},
	},
	{
		ID:   IDLoopgate,
		Name: "Loopgate",
		Kind: KindProduct,
		Settings: []SettingSpec{
			{
				Key:      KeyBaseURL,
				Label:    "Endereço da API",
				Kind:     SettingURL,
				Required: true,
				Hint:     "Raiz HTTPS da API do Loopgate.",
				Storage:  storeColumn,
			},
			{
				Key:      KeyAPIToken,
				Label:    "Token de acesso",
				Kind:     SettingSecret,
				Required: true,
				Hint:     "Token enviado no cabeçalho Authorization. Gravado cifrado e nunca devolvido.",
				Storage:  storeSecret,
			},
		},
	},
	{
		ID:   IDHorsepass,
		Name: "Horsepass",
		Kind: KindProduct,
		Settings: []SettingSpec{
			{
				Key:      KeyBaseURL,
				Label:    "Endereço da API",
				Kind:     SettingURL,
				Required: true,
				Hint:     "Raiz HTTPS da API do Horsepass.",
				Storage:  storeColumn,
			},
			{
				Key:      KeyAPIToken,
				Label:    "Token de acesso",
				Kind:     SettingSecret,
				Required: true,
				Hint:     "Token enviado no cabeçalho Authorization. Gravado cifrado e nunca devolvido.",
				Storage:  storeSecret,
			},
		},
	},
	{
		ID:   IDPostgres,
		Name: "PostgreSQL",
		Kind: KindInfrastructure,
		Settings: []SettingSpec{
			{
				Key:      KeyDatabaseURL,
				Label:    "DSN do banco",
				Kind:     SettingSecret,
				Required: true,
				Hint:     "Definido por DATABASE_URL no ambiente; não é editável por esta API.",
				Storage:  storeEnvironment,
			},
		},
	},
	{
		ID:   IDRedis,
		Name: "Redis",
		Kind: KindInfrastructure,
		Settings: []SettingSpec{
			{
				Key:      KeyRedisURL,
				Label:    "DSN do cache",
				Kind:     SettingSecret,
				Required: false,
				Hint:     "Definido por REDIS_URL no ambiente; ausente significa cache desligado.",
				Storage:  storeEnvironment,
			},
		},
	},
	{
		ID:       IDWorker,
		Name:     "Worker",
		Kind:     KindInfrastructure,
		Settings: []SettingSpec{},
	},
}

func Catalog() []CatalogEntry {
	out := make([]CatalogEntry, len(catalog))
	copy(out, catalog)
	return out
}

func entryOf(id string) (CatalogEntry, bool) {
	for _, candidate := range catalog {
		if candidate.ID == id {
			return candidate, true
		}
	}
	return CatalogEntry{}, false
}

func (e CatalogEntry) spec(key string) (SettingSpec, bool) {
	for _, candidate := range e.Settings {
		if candidate.Key == key {
			return candidate, true
		}
	}
	return SettingSpec{}, false
}
