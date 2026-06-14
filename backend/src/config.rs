use serde::Deserialize;
use serde_json::from_str;

#[derive(Debug, Deserialize)]
struct PortConfigJson {
    version: String,
    frontend: PortConfigFrontend,
    backend: PortConfigBackend,
}

#[derive(Debug, Deserialize)]
struct PortConfigFrontend {
    port: u16,
    host: String,
    schema: String,
}

#[derive(Debug, Deserialize)]
struct PortConfigBackend {
    port: u16,
    host: String,
    schema: String,
    #[serde(rename = "originalRequestedPort")]
    original_requested_port: u32,
    #[serde(rename = "portMappingNote")]
    port_mapping_note: String,
    #[serde(rename = "corsOrigin")]
    cors_origin: String,
}

const PORTS_CONFIG_JSON: &str = include_str!("../../ports-config.json");

#[derive(Debug, Clone)]
pub struct PortConfig {
    pub version: String,
    pub backend_port: u16,
    pub backend_host: String,
    pub backend_schema: String,
    pub frontend_port: u16,
    pub frontend_host: String,
    pub frontend_schema: String,
    pub original_requested_port: u32,
    pub port_mapping_note: String,
    pub cors_origin: String,
}

impl PortConfig {
    pub fn load() -> Self {
        let cfg: PortConfigJson = from_str(PORTS_CONFIG_JSON)
            .expect("Failed to parse ports-config.json");

        PortConfig {
            version: cfg.version,
            backend_port: cfg.backend.port,
            backend_host: cfg.backend.host,
            backend_schema: cfg.backend.schema,
            frontend_port: cfg.frontend.port,
            frontend_host: cfg.frontend.host,
            frontend_schema: cfg.frontend.schema,
            original_requested_port: cfg.backend.original_requested_port,
            port_mapping_note: cfg.backend.port_mapping_note,
            cors_origin: cfg.backend.cors_origin,
        }
    }

    pub fn backend_url(&self) -> String {
        format!("{}://{}:{}", self.backend_schema, self.frontend_host, self.backend_port)
    }

    pub fn frontend_url(&self) -> String {
        format!("{}://{}:{}", self.frontend_schema, self.frontend_host, self.frontend_port)
    }

    pub fn bind_addr(&self) -> String {
        format!("{}:{}", self.backend_host, self.backend_port)
    }
}
