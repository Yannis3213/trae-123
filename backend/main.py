from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware
from starlette.routing import Route, Mount
from starlette.requests import Request

from database import init_schema, seed_data, get_db

from routes.auth import login, current_user
from routes.tickets import (
    list_tickets,
    get_ticket,
    create_ticket,
    update_ticket,
    supplement_ticket,
    submit_ticket,
    return_ticket,
    resubmit_ticket,
    audit_pass_ticket,
    process_ticket,
    submit_archive,
    archive_ticket,
    batch_submit,
    batch_return,
    get_batch_detail,
    get_batch_audit,
    get_ticket_batches,
    get_supplement_details,
    get_ticket_warnings_api,
    get_ticket_audits,
    get_statistics,
)

def startup():
    init_schema()
    seed_data()

routes = [
    Route('/api/auth/login', login, methods=['POST']),
    Route('/api/auth/me', current_user, methods=['GET']),
    Route('/api/tickets', list_tickets, methods=['GET']),
    Route('/api/tickets', create_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}', get_ticket, methods=['GET']),
    Route('/api/tickets/{ticket_id:int}', update_ticket, methods=['PUT']),
    Route('/api/tickets/{ticket_id:int}/supplement', supplement_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/submit', submit_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/return', return_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/resubmit', resubmit_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/audit-pass', audit_pass_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/process', process_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/submit-archive', submit_archive, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/archive', archive_ticket, methods=['POST']),
    Route('/api/tickets/batch/submit', batch_submit, methods=['POST']),
    Route('/api/tickets/batch/return', batch_return, methods=['POST']),
    Route('/api/tickets/batch/detail', get_batch_detail, methods=['GET']),
    Route('/api/tickets/batch/audit', get_batch_audit, methods=['GET']),
    Route('/api/tickets/{ticket_id:int}/supplement', supplement_ticket, methods=['POST']),
    Route('/api/tickets/{ticket_id:int}/supplement-details', get_supplement_details, methods=['GET']),
    Route('/api/tickets/{ticket_id:int}/warnings', get_ticket_warnings_api, methods=['GET']),
    Route('/api/tickets/{ticket_id:int}/batches', get_ticket_batches, methods=['GET']),
    Route('/api/tickets/{ticket_id:int}/audits', get_ticket_audits, methods=['GET']),
    Route('/api/statistics', get_statistics, methods=['GET']),
]

app = Starlette(routes=routes, on_startup=[startup])

app.add_middleware(
    CORSMiddleware,
    allow_origins=['http://localhost:3005'],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

@app.route('/api/health')
async def health(request):
    return JSONResponse({'status': 'ok', 'message': '城市公交公司-月底集中处理投诉工单系统 API 运行正常'})
