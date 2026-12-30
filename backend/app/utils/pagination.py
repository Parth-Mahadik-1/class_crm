import math
import sqlalchemy as sa
from flask import request

from app.extensions import db


def parse_pagination_args(default_per_page: int = 10, max_per_page: int = 100) -> tuple[int, int]:
    try:
        page = int(request.args.get("page", 1))
    except ValueError:
        page = 1
    try:
        per_page = int(request.args.get("per_page", default_per_page))
    except ValueError:
        per_page = default_per_page

    page = max(1, page)
    per_page = max(1, min(per_page, max_per_page))
    return page, per_page


def paginate_select(stmt, *, page: int, per_page: int) -> tuple[list, dict]:
    count_stmt = sa.select(sa.func.count()).select_from(stmt.order_by(None).subquery())
    total = int(db.session.execute(count_stmt).scalar_one())
    pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = db.session.execute(stmt.offset((page - 1) * per_page).limit(per_page)).all()
    return items, {
        "page": page,
        "per_page": per_page,
        "total": total,
        "pages": pages,
    }
