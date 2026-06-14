from django.db.models import Count
from ninja import Router
from .models import User, Role, ExtensionApplication, AppStatus, ImportBatch, BatchResult

api = Router()


def _get_user(request):
    user_id = request.headers.get("X-User-Id", "")
    if not user_id:
        return None
    try:
        return User.objects.get(id=int(user_id))
    except (User.DoesNotExist, ValueError):
        return None


@api.get("overview")
def stats_overview(request):
    qs = ExtensionApplication.objects.all()
    total = qs.count()
    by_status = dict(qs.values_list("status").annotate(count=Count("id")))
    by_role = {}
    for role_val, role_label in Role.choices:
        users = User.objects.filter(role=role_val)
        by_role[role_val] = {
            "label": role_label,
            "user_count": users.count(),
            "application_count": ExtensionApplication.objects.filter(current_handler__role=role_val).count(),
        }
    return {
        "total": total,
        "pending_correction": by_status.get(AppStatus.PENDING_CORRECTION, 0),
        "under_review": by_status.get(AppStatus.UNDER_REVIEW, 0),
        "completed": by_status.get(AppStatus.COMPLETED, 0),
        "by_role": by_role,
    }


@api.get("by-status")
def stats_by_status(request):
    rows = ExtensionApplication.objects.values_list("status").annotate(count=Count("id"))
    return {status: count for status, count in rows}


@api.get("by-handler")
def stats_by_handler(request):
    rows = (
        ExtensionApplication.objects
        .values("current_handler__id", "current_handler__display_name", "current_handler__role")
        .annotate(count=Count("id"))
    )
    return [
        {
            "handler_id": r["current_handler__id"],
            "handler_name": r["current_handler__display_name"] or "",
            "handler_role": r["current_handler__role"],
            "count": r["count"],
        }
        for r in rows if r["current_handler__id"]
    ]


@api.get("batch-summary")
def stats_batch_summary(request):
    batches = ImportBatch.objects.all()
    return [
        {
            "id": b.id,
            "batch_no": b.batch_no,
            "source": b.source,
            "total_count": b.total_count,
            "success_count": b.success_count,
            "fail_count": b.fail_count,
            "imported_at": b.imported_at.isoformat() if b.imported_at else "",
        }
        for b in batches
    ]
