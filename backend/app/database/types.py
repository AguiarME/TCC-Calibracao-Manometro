"""Tipos de coluna portáveis entre SQL Server e SQLite."""
import uuid

from sqlalchemy import BigInteger, Integer
from sqlalchemy.types import CHAR, TypeDecorator
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER

# Chave primária: BIGINT no SQL Server. No SQLite só "INTEGER PRIMARY KEY"
# autoincrementa (BIGINT dá erro de NOT NULL no insert), então lá vira Integer.
BigIntegerPK = BigInteger().with_variant(Integer, "sqlite")


class GUID(TypeDecorator):
    """UUID: UNIQUEIDENTIFIER no SQL Server, CHAR(32) com o hex no SQLite."""

    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "mssql":
            return dialect.type_descriptor(UNIQUEIDENTIFIER())
        return dialect.type_descriptor(CHAR(32))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        if dialect.name == "mssql":
            return str(value)
        if not isinstance(value, uuid.UUID):
            value = uuid.UUID(str(value))
        return value.hex

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        if isinstance(value, uuid.UUID):
            return value
        return uuid.UUID(str(value))
