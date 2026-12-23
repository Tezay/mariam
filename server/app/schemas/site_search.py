"""The public search across sites."""
from marshmallow import EXCLUDE, Schema, ValidationError, fields, validate, validates_schema

from ..data.site_profile import FORMULAS, PAYMENT_METHODS, SERVICES
from ..services.site_search import SORTS
from ..services.site_status import STATUSES
from .common import NamedRefSchema, PageQuerySchema

RADIUS_MAX_KM = 500
SITES_MAX = 50


class Coordinates(fields.Str):
    """`lat,lon` in decimal degrees."""

    def _deserialize(self, value, attr, data, **kwargs):
        try:
            lat, lon = (float(part) for part in super()._deserialize(value, attr, data).split(','))
        except ValueError as error:
            raise ValidationError('Une position « latitude,longitude ».') from error
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValidationError('Position hors des limites.')
        return lat, lon


class SiteSearchQuerySchema(PageQuerySchema):
    class Meta:
        unknown = EXCLUDE

    q = fields.Str(
        load_default='', validate=validate.Length(max=100),
        metadata={'description': "Words of a site's name, address, city or postcode, or of its "
                                 "organization's name; accents, case and small typos ignored"},
    )
    org = fields.Str(metadata={'description': "An organization's slug"})
    site = fields.List(
        fields.Str(validate=validate.Regexp(r'^[a-z0-9-]+/[a-z0-9-]+$', error='Un site « organisation/site ».')),
        validate=validate.Length(max=SITES_MAX),
        metadata={'description': "Repeatable `org/site`: these sites only, such as a visitor's favourites"},
    )
    formula = fields.List(
        fields.Str(validate=validate.OneOf(FORMULAS)),
        metadata={'description': "Repeatable: sites offering any of them"},
    )
    payment = fields.List(
        fields.Str(validate=validate.OneOf(PAYMENT_METHODS)),
        metadata={'description': "Repeatable: sites taking any of them"},
    )
    service = fields.List(
        fields.Str(validate=validate.OneOf(SERVICES)),
        metadata={'description': "Repeatable: sites offering all of them"},
    )
    wheelchair_access = fields.Bool(metadata={'description': "Only the sites declared accessible"})
    open_now = fields.Bool(metadata={'description': "Only the sites serving now"})
    near = Coordinates(
        metadata={'description': "`lat,lon`: adds each site's `distance_m`; round it, it "
                                 "only orders the list"},
    )
    radius = fields.Float(
        validate=validate.Range(min=0.1, max=RADIUS_MAX_KM),
        metadata={'description': "Kilometres around `near`"},
    )
    sort = fields.Str(
        validate=validate.OneOf(SORTS),
        metadata={'description': "`relevance` by default with `q`, else `distance` with "
                                 "`near`, else `name`; `popular`: most visited over 30 days"},
    )
    per_page = fields.Int(load_default=20, validate=validate.Range(min=1, max=200))

    @validates_schema
    def check_near(self, data, **kwargs):
        if 'near' not in data and (data.get('sort') == 'distance' or 'radius' in data):
            raise ValidationError('Une position est nécessaire.', 'near')


class SiteResultSchema(Schema):
    slug = fields.Str(required=True)
    name = fields.Str(required=True)
    org = fields.Nested(NamedRefSchema, required=True)
    url = fields.Str(required=True, metadata={'description': "The site's public page"})
    logo_url = fields.Str(required=True, allow_none=True)
    cover_url = fields.Str(required=True, allow_none=True)
    address_label = fields.Str(required=True, allow_none=True)
    address_city = fields.Str(required=True, allow_none=True)
    address_postcode = fields.Str(required=True, allow_none=True)
    address_lat = fields.Float(required=True, allow_none=True)
    address_lon = fields.Float(required=True, allow_none=True)
    distance_m = fields.Int(
        required=True, allow_none=True, metadata={'description': "From `near`, when given"}
    )
    formulas = fields.List(fields.Str(validate=validate.OneOf(FORMULAS)), required=True)
    payment_methods = fields.List(fields.Str(validate=validate.OneOf(PAYMENT_METHODS)), required=True)
    services = fields.List(fields.Str(validate=validate.OneOf(SERVICES)), required=True)
    wheelchair_access = fields.Bool(required=True, allow_none=True, metadata={'description': "None when unknown"})
    status = fields.Str(
        required=True, validate=validate.OneOf(STATUSES),
        metadata={'description': "At the time of the request, Paris time"},
    )
    opens_at = fields.Str(
        required=True, allow_none=True, metadata={'description': "HH:MM, when it serves today"}
    )
    closes_at = fields.Str(required=True, allow_none=True, metadata={'description': "HH:MM"})
    next_service = fields.Date(
        required=True, allow_none=True,
        metadata={'description': "Once today's service is over: the next day it serves"},
    )
    menu_today = fields.List(
        fields.Str(), required=True,
        metadata={'description': "Main dishes of today's published menu; empty without one"},
    )


class SiteResultListSchema(Schema):
    items = fields.List(fields.Nested(SiteResultSchema), required=True)
    total_count = fields.Int(required=True)
