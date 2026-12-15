"""benchmark deals and contributions

Revision ID: 0001
Revises: 
Create Date: 2026-12-15 05:03:49.727083
"""
import sqlalchemy as sa
from alembic import op


revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('contributions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('source', sa.Text(), nullable=True),
    sa.Column('rows_added', sa.Integer(), server_default='0', nullable=False),
    sa.Column('undone_at', sa.DateTime(timezone=True), nullable=True),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_contributions'))
    )
    op.create_table('deals',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('sector', sa.Text(), nullable=False),
    sa.Column('leverage', sa.Float(), nullable=True),
    sa.Column('ltv', sa.Float(), nullable=True),
    sa.Column('ev_ebitda', sa.Float(), nullable=True),
    sa.Column('mark', sa.Float(), nullable=True),
    sa.Column('gross_irr', sa.Float(), nullable=True),
    sa.Column('gross_moc', sa.Float(), nullable=True),
    sa.Column('margin_bps', sa.Float(), nullable=True),
    sa.Column('all_in_bps', sa.Float(), nullable=True),
    sa.Column('yield', sa.Float(), nullable=True),
    sa.Column('oid', sa.Float(), nullable=True),
    sa.Column('deal_id', sa.Text(), nullable=False),
    sa.Column('company', sa.Text(), nullable=False),
    sa.Column('fund', sa.Text(), nullable=False),
    sa.Column('quarter', sa.Date(), nullable=False),
    sa.Column('country', sa.Text(), nullable=False),
    sa.Column('security_type', sa.Text(), nullable=False),
    sa.Column('covenant', sa.Text(), nullable=True),
    sa.Column('risk_category', sa.Integer(), nullable=True),
    sa.Column('carrying_value_eur', sa.Float(), nullable=True),
    sa.Column('ebitda_eur_m', sa.Float(), nullable=True),
    sa.Column('ev_eur_m', sa.Float(), nullable=True),
    sa.Column('floor_bps', sa.Float(), nullable=True),
    sa.Column('contribution_id', sa.Integer(), nullable=True),
    sa.ForeignKeyConstraint(['contribution_id'], ['contributions.id'], name=op.f('fk_deals_contribution_id_contributions')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_deals')),
    sa.UniqueConstraint('deal_id', 'quarter', name=op.f('uq_deals_deal_id'))
    )
    op.create_index(op.f('ix_deals_contribution_id'), 'deals', ['contribution_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_deals_contribution_id'), table_name='deals')
    op.drop_table('deals')
    op.drop_table('contributions')
