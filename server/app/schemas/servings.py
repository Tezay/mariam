"""Where and when a dish is served."""
from marshmallow import Schema, fields, validate

from .common import NamedRefSchema, PageQuerySchema
from .public import PublicDishSchema


class ServingQuerySchema(PageQuerySchema):
    q = fields.Str(
        required=True, validate=validate.Length(min=2, max=100),
        metadata={'description': "Words of a dish's name; accents, case and small typos ignored"},
    )
    org = fields.Str(metadata={'description': "An organization's slug"})
    per_page = fields.Int(load_default=20, validate=validate.Range(min=1, max=100))


class ServingCategorySchema(Schema):
    label = fields.Str(required=True)
    parent = fields.Str(
        required=True, allow_none=True, metadata={'description': "The category it is a subcategory of"}
    )
    color_key = fields.Str(required=True, allow_none=True)


class ServingSchema(Schema):
    date = fields.Date(required=True)
    dish = fields.Nested(PublicDishSchema, required=True)
    category = fields.Nested(
        ServingCategorySchema, required=True, metadata={'description': "The menu category it is in"}
    )
    site = fields.Nested(NamedRefSchema, required=True)
    org = fields.Nested(NamedRefSchema, required=True)
    url = fields.Str(required=True, metadata={'description': "The site's public page on that day"})


class ServingListSchema(Schema):
    items = fields.List(fields.Nested(ServingSchema), required=True)
    total_count = fields.Int(required=True)
