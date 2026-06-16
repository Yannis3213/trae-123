import json
from typing import Optional, List, Dict, Any
from . import database


def get_form_summary(form_id: int, user_role: Optional[str] = None) -> Optional[Dict[str, Any]]:
    form = database.query_one(
        """SELECT id, form_no, registration_id, event_id, reader_name, reader_card_no,
                  reader_phone, activity_title, activity_date, form_status, source,
                  import_batch_id, has_discrepancy, discrepancy_fields, deadline,
                  created_at, updated_at, created_by, current_handler, version
           FROM reader_activity_forms WHERE id = ?""",
        (form_id,),
    )
    if not form:
        return None

    form_dict = dict(form)
    form_dict["has_discrepancy"] = bool(form_dict.get("has_discrepancy", 0))

    discrepancies = []
    if form_dict.get("has_discrepancy") and form_dict.get("discrepancy_fields"):
        try:
            fields = json.loads(form_dict["discrepancy_fields"])
            if isinstance(fields, list) and len(fields) > 0 and isinstance(fields[0], dict):
                registration_info = None
                event_info = None

                if form.get("registration_id"):
                    registration_info = database.query_one(
                        "SELECT * FROM registrations WHERE id = ?",
                        (form["registration_id"],),
                    )
                if form.get("event_id"):
                    event_info = database.query_one(
                        "SELECT * FROM events WHERE id = ?",
                        (form["event_id"],),
                    )

                for d in fields:
                    if registration_info and d.get("field_name") in registration_info:
                        d["online_value"] = str(registration_info[d["field_name"]])
                    if event_info:
                        if d.get("field_name") == "activity_title":
                            d["online_value"] = event_info["title"]
                        elif d.get("field_name") == "activity_date":
                            d["online_value"] = event_info["event_date"]
                discrepancies = fields
        except (json.JSONDecodeError, TypeError):
            pass

    exception_reasons = []
    exceptions_query = "SELECT * FROM exception_reasons WHERE form_id = ?"
    exc_params = [form_id]
    if user_role == "registrar":
        exceptions_query += " AND resolved = 0"
    exceptions_query += " ORDER BY created_at DESC"
    exception_reasons = database.query_all(exceptions_query, tuple(exc_params))
    exception_reasons = [
        {**e, "resolved": bool(e.get("resolved", 0))}
        for e in exception_reasons
    ]

    processing_records = database.query_all(
        "SELECT * FROM processing_records WHERE form_id = ? ORDER BY created_at DESC LIMIT 10",
        (form_id,),
    )

    audit_notes_query = "SELECT * FROM audit_notes WHERE form_id = ?"
    audit_params = [form_id]
    if user_role == "registrar":
        audit_notes_query += " AND note_type IN ('correction', 'review')"
    audit_notes_query += " ORDER BY created_at DESC LIMIT 5"
    audit_notes = database.query_all(audit_notes_query, tuple(audit_params))

    return {
        "id": form_dict["id"],
        "form_no": form_dict["form_no"],
        "form_status": form_dict["form_status"],
        "source": form_dict["source"],
        "has_discrepancy": form_dict["has_discrepancy"],
        "deadline": form_dict.get("deadline"),
        "updated_at": form_dict.get("updated_at"),
        "discrepancies": discrepancies,
        "exception_reasons": exception_reasons,
        "processing_records": processing_records,
        "audit_notes": audit_notes,
    }


def _calculate_business_priority(form: Dict[str, Any]) -> int:
    priority = 0
    if form.get("has_discrepancy") and form.get("source") == "import":
        priority += 100
    if form.get("form_status") == "correction_needed":
        priority += 50
    if form.get("has_discrepancy"):
        priority += 25
    if form.get("source") == "import":
        priority += 10
    return priority


def get_form_summary_by_registration(
    registration_id: int, user_role: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    forms = database.query_all(
        """SELECT id, has_discrepancy, source, form_status, business_priority, created_at
           FROM reader_activity_forms WHERE registration_id = ?""",
        (registration_id,),
    )
    if not forms:
        return None

    best_form = None
    best_score = -1

    for form in forms:
        score = _calculate_business_priority(form)
        score += form.get("business_priority", 0)
        if score > best_score:
            best_score = score
            best_form = form
        elif score == best_score:
            if form["created_at"] > best_form["created_at"]:
                best_form = form

    return get_form_summary(best_form["id"], user_role)
