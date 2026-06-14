use actix_web::web;
use crate::services::documents;

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/documents")
            .route("", web::post().to(documents::create_document))
            .route("", web::get().to(documents::list_documents))
            .route("/process", web::post().to(documents::process_document))
            .route("/batch-process", web::post().to(documents::batch_process_documents))
            .route("/batch-records", web::get().to(documents::list_batch_records))
            .route("/batch-records/{id}", web::get().to(documents::get_batch_items))
            .route("/batch-retry", web::post().to(documents::retry_batch_failed))
            .route("/attachments", web::post().to(documents::upload_attachment))
            .route("/ledgers", web::post().to(documents::import_ledger))
            .route("/{id}", web::get().to(documents::get_document_detail))
    )
    .route("/dashboard", web::get().to(documents::get_dashboard))
    .route("/evidence", web::get().to(documents::get_evidence_panel))
    .route("/audit-logs", web::get().to(documents::get_audit_logs));
}
