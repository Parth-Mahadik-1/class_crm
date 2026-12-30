"""Enable RLS on all tables in PostgreSQL to block public Data API access

Revision ID: 9f4c2a1b7d30
Revises: e812d6d31905
Create Date: 2026-12-30 11:35:00.000000

"""
from alembic import op

# revision identifiers, used by Alembic.
revision = "9f4c2a1b7d30"
down_revision = "e812d6d31905"
branch_labels = None
depends_on = None

PROTECTED_TABLES = (
    "users",
    "admin_profiles",
    "standards",
    "batches",
    "students",
    "staff",
    "change_history",
    "class_sessions",
    "attendance_records",
    "notifications",
    "alembic_version",
)


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table_name in PROTECTED_TABLES:
        op.execute(f'ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY;')


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table_name in reversed(PROTECTED_TABLES):
        op.execute(f'ALTER TABLE "{table_name}" DISABLE ROW LEVEL SECURITY;')
