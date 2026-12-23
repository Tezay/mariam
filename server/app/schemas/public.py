"""What an anonymous caller may read of an organization and its sites."""
from marshmallow import EXCLUDE, Schema, ValidationError, fields, validate, validates_schema

from ..data.site_profile import FORMULAS, LINK_KINDS, PAYMENT_METHODS, SERVICES
from ..models import RATING_MAX, RATING_MIN
from ..models.menu_vote import VOTE_ICON_PRESETS
from ..services.menu_window import MAX_RANGE_DAYS
from .common import NamedRefSchema, PageQuerySchema
from .site_search import SiteResultSchema
from .taxonomy import CertificationSchema, DietaryTagSchema

# Long enough for a SHA-256 hex digest, and a bound on what an anonymous caller
# can push into the Redis key space.
FINGERPRINT_MAX = 128


class ServiceHoursDaySchema(Schema):
    open = fields.Str(required=True, metadata={'description': "HH:MM"})
    close = fields.Str(required=True, metadata={'description': "HH:MM"})


class PublicOrgSchema(Schema):
    slug = fields.Str(required=True)
    name = fields.Str(required=True)


class PublicOrgSummarySchema(PublicOrgSchema):
    site_count = fields.Int(required=True, metadata={'description': "Its active sites"})
    cities = fields.List(fields.Str(), required=True, metadata={'description': "Theirs, by name"})
    serving_count = fields.Int(required=True, metadata={'description': "The sites serving now"})


class PublicOrgListSchema(Schema):
    items = fields.List(fields.Nested(PublicOrgSummarySchema), required=True)


class PublicSiteSummarySchema(Schema):
    slug = fields.Str(required=True)
    name = fields.Str(required=True)
    logo_url = fields.Str(required=True, allow_none=True)


class MenuWindowSchema(Schema):
    start = fields.Date(data_key='from', required=True)
    end = fields.Date(data_key='to', required=True)


class PublicSitePhotoSchema(Schema):
    url = fields.Str(required=True)
    alt = fields.Str(required=True, metadata={'description': "For screen readers"})
    order = fields.Int(required=True)


class SiteLinkSchema(Schema):
    kind = fields.Str(required=True, validate=validate.OneOf(LINK_KINDS))
    url = fields.Str(required=True)
    label = fields.Str(
        required=True, allow_none=True, metadata={'description': "A website's; None for the others"}
    )


class PublicSiteSchema(Schema):
    slug = fields.Str(required=True)
    name = fields.Str(required=True)
    tagline = fields.Str(required=True, allow_none=True)
    description = fields.Str(
        required=True, allow_none=True, metadata={'description': "Paragraphs, split by blank lines"}
    )
    logo_url = fields.Str(required=True, allow_none=True)
    cover_url = fields.Str(required=True, allow_none=True)
    photos = fields.List(fields.Nested(PublicSitePhotoSchema), required=True)
    address_label = fields.Str(required=True, allow_none=True)
    address_city = fields.Str(required=True, allow_none=True)
    address_postcode = fields.Str(required=True, allow_none=True)
    address_lat = fields.Float(required=True, allow_none=True)
    address_lon = fields.Float(required=True, allow_none=True)
    access_info = fields.Str(
        required=True, allow_none=True, metadata={'description': "How to get there; paragraphs"}
    )
    quality_commitments = fields.Str(
        required=True, allow_none=True, metadata={'description': "Paragraphs"}
    )
    formulas = fields.List(
        fields.Str(validate=validate.OneOf(FORMULAS)), required=True,
        metadata={'description': "What it offers, in the order of the closed list"},
    )
    services = fields.List(
        fields.Str(validate=validate.OneOf(SERVICES)), required=True,
        metadata={'description': "In the order of the closed list"},
    )
    links = fields.List(fields.Nested(SiteLinkSchema), required=True)
    email = fields.Str(required=True, allow_none=True)
    phone = fields.Str(required=True, allow_none=True)
    service_capacity = fields.Int(
        required=True, allow_none=True,
        metadata={'description': "Meals the team can serve in one service"}
    )
    payment_methods = fields.List(
        fields.Str(validate=validate.OneOf(PAYMENT_METHODS)), required=True, allow_none=True
    )
    wheelchair_access = fields.Bool(
        required=True, allow_none=True, metadata={'description': "None when unknown"}
    )
    service_days = fields.List(
        fields.Int(), required=True, metadata={'description': "0 is Monday"}
    )
    service_hours = fields.Dict(
        keys=fields.Str(), values=fields.Nested(ServiceHoursDaySchema), required=True
    )
    vote_enabled = fields.Bool(required=True)
    vote_icon_preset = fields.Str(required=True, validate=validate.OneOf(VOTE_ICON_PRESETS))
    dietary_tags = fields.List(fields.Nested(DietaryTagSchema), required=True)
    certifications = fields.List(fields.Nested(CertificationSchema), required=True)
    menu_window = fields.Nested(
        MenuWindowSchema,
        required=True,
        metadata={'description': "The dates whose published menus can be read"},
    )


class EgalimDeclarationSchema(Schema):
    year = fields.Int(required=True, metadata={'description': "The year of the purchases"})
    sustainable_share = fields.Float(
        required=True, metadata={'description': "Percent of the year's food purchases, by value"}
    )
    organic_share = fields.Float(
        required=True, metadata={'description': "Percent, within the sustainable share"}
    )
    territorial_share = fields.Float(
        required=True, allow_none=True,
        metadata={'description': "Percent from a territorial food project"},
    )


class MenuSharesSchema(Schema):
    days = fields.Int(required=True)
    labelled = fields.Int(required=True, metadata={'description': "Percent of served dishes"})
    homemade = fields.Int(required=True)
    local = fields.Int(required=True)
    seasonal = fields.Int(required=True)
    vegetarian = fields.Int(
        required=True, allow_none=True,
        metadata={'description': "Percent of served main dishes; None without one"},
    )


class QualitySchema(Schema):
    declaration = fields.Nested(
        EgalimDeclarationSchema, required=True, allow_none=True,
        metadata={'description': "The latest year declared"},
    )
    menus = fields.Nested(
        MenuSharesSchema, required=True, allow_none=True,
        metadata={'description': "Over the published menus of the last days; None without one"},
    )
    labels = fields.List(
        fields.Nested(CertificationSchema), required=True,
        metadata={'description': "Those of the dishes served over the same days"},
    )


class OrgQualitySchema(Schema):
    menus = fields.Nested(
        MenuSharesSchema, required=True, allow_none=True,
        metadata={'description': "Over the published menus of all its sites; None without one"},
    )
    labels = fields.List(fields.Nested(CertificationSchema), required=True)


class OrgClosureSchema(Schema):
    site = fields.Nested(NamedRefSchema, required=True)
    start_date = fields.Date(required=True)
    end_date = fields.Date(required=True, metadata={'description': "Included"})
    reason = fields.Str(required=True, allow_none=True)


class OrgOverviewSchema(Schema):
    site_count = fields.Int(required=True)
    cities = fields.List(fields.Str(), required=True)
    serving_count = fields.Int(required=True, metadata={'description': "Sites serving now"})
    capacity_reached = fields.List(
        fields.Nested(NamedRefSchema), required=True,
        metadata={'description': "Sites serving now at their full capacity"},
    )
    closures = fields.List(
        fields.Nested(OrgClosureSchema), required=True,
        metadata={'description': "Exceptional closures under way or within 14 days"},
    )
    wheelchair_access_count = fields.Int(
        required=True, metadata={'description': "Sites declared accessible"}
    )
    formulas = fields.Dict(
        keys=fields.Str(validate=validate.OneOf(FORMULAS)), values=fields.Int(), required=True,
        metadata={'description': "How many sites offer each formula"},
    )
    payment_methods = fields.Dict(
        keys=fields.Str(validate=validate.OneOf(PAYMENT_METHODS)), values=fields.Int(),
        required=True,
    )
    services = fields.Dict(
        keys=fields.Str(validate=validate.OneOf(SERVICES)), values=fields.Int(), required=True,
    )
    quality = fields.Nested(OrgQualitySchema, required=True)
    sites = fields.List(
        fields.Nested(SiteResultSchema), required=True,
        metadata={'description': "Every active site, the most visited over 30 days first"},
    )


class LiveStatusSchema(Schema):
    capacity_reached = fields.Bool(required=True)
    reached_at = fields.DateTime(
        required=True, allow_none=True, metadata={'description': "When it was reached today"}
    )


class CrowdFavouriteSchema(Schema):
    votes = fields.Int(required=True, metadata={'description': "Votes naming the dish"})
    liked = fields.Int(required=True, metadata={'description': "Those that liked the meal"})


class FavouriteDishSchema(CrowdFavouriteSchema):
    name = fields.Str(required=True)
    image_url = fields.Str(required=True, allow_none=True)


class FavouriteDishListSchema(Schema):
    items = fields.List(
        fields.Nested(FavouriteDishSchema), required=True,
        metadata={'description': "Best liked first; empty on a site that does not show them"},
    )


class PublicDishSchema(Schema):
    id = fields.Int(required=True)
    name = fields.Str(required=True)
    image_url = fields.Str(required=True, allow_none=True)
    tags = fields.List(fields.Nested(DietaryTagSchema), required=True)
    certifications = fields.List(fields.Nested(CertificationSchema), required=True)
    crowd_favourite = fields.Nested(
        CrowdFavouriteSchema, required=True, allow_none=True, dump_default=None,
        metadata={'description': "One of its site's three best liked dishes, on a site showing them"},
    )


class PublicMenuItemSchema(Schema):
    id = fields.Int(required=True)
    category_id = fields.Int(required=True)
    dish = fields.Nested(PublicDishSchema, required=True)
    order = fields.Int(required=True)
    is_out_of_stock = fields.Bool(required=True)
    out_of_stock_at = fields.DateTime(
        required=True, allow_none=True, metadata={'description': 'When it ran out, if it did'}
    )


class PublicCategorySchema(Schema):
    id = fields.Int(required=True)
    label = fields.Str(required=True)
    is_highlighted = fields.Bool(required=True)
    order = fields.Int(required=True)
    color_key = fields.Str(required=True, allow_none=True)
    items = fields.List(fields.Nested(PublicMenuItemSchema))
    subcategories = fields.List(fields.Nested(lambda: PublicCategorySchema()))

    def get_attribute(self, obj, attr, default):
        # A category with subcategories has no `items` key, and marshmallow would
        # otherwise read the dict's own `items` method in its place.
        return obj.get(attr, default)


class PublicImageSchema(Schema):
    url = fields.Str(required=True)
    order = fields.Int(required=True)


class PublicSubstitutionSchema(Schema):
    dish = fields.Nested(PublicDishSchema, required=True)
    order = fields.Int(required=True)


class PublicMenuSchema(Schema):
    date = fields.Date(required=True)
    chef_note = fields.Str(required=True, allow_none=True)
    categories = fields.List(
        fields.Nested(PublicCategorySchema), attribute='by_category', required=True
    )
    substitutions = fields.Dict(
        keys=fields.Str(),
        values=fields.List(fields.Nested(PublicSubstitutionSchema)),
        required=True,
        metadata={'description': "Dishes that may replace another, by category id"},
    )


class MenuRangeQuerySchema(Schema):
    class Meta:
        unknown = EXCLUDE

    start = fields.Date(data_key='from', metadata={'description': "First day; today by default"})
    end = fields.Date(
        data_key='to', metadata={'description': "Last day, included; the window's end by default"}
    )

    @validates_schema
    def check_range(self, data, **kwargs):
        start, end = data.get('start'), data.get('end')
        if start and end:
            if end < start:
                raise ValidationError('La fin précède le début.', 'to')
            if (end - start).days + 1 > MAX_RANGE_DAYS:
                raise ValidationError(f'{MAX_RANGE_DAYS} jours au plus.', 'to')


class PublicNewsSchema(Schema):
    id = fields.Int(required=True)
    title = fields.Str(required=True)
    summary = fields.Str(required=True, allow_none=True)
    description = fields.Str(required=True, allow_none=True)
    color = fields.Str(required=True, allow_none=True)
    date = fields.Date(required=True, allow_none=True, metadata={'description': "None if undated"})
    pinned = fields.Bool(required=True)
    published_at = fields.DateTime(
        required=True, allow_none=True, metadata={'description': "None for a draft"}
    )
    images = fields.List(fields.Nested(PublicImageSchema), required=True)


class OrgNewsQuerySchema(PageQuerySchema):
    per_page = fields.Int(load_default=6, validate=validate.Range(min=1, max=50))


class OrgNewsSchema(PublicNewsSchema):
    site = fields.Nested(NamedRefSchema, required=True)


class OrgNewsListSchema(Schema):
    items = fields.List(fields.Nested(OrgNewsSchema), required=True)
    total_count = fields.Int(required=True)


class DeviceHeaderSchema(Schema):
    class Meta:
        unknown = EXCLUDE

    device_id = fields.Str(
        data_key='Device-Id',
        validate=validate.Length(max=200),
        metadata={'description': "The token from POST /v1/devices"},
    )


class DeviceSchema(Schema):
    device_id = fields.Str(required=True)


class VoteInputSchema(Schema):
    class Meta:
        unknown = EXCLUDE

    rating = fields.Int(required=True, validate=validate.Range(min=RATING_MIN, max=RATING_MAX))
    dish_ids = fields.List(fields.Int(), load_default=list, validate=validate.Length(max=10))
    fingerprint = fields.Str(
        allow_none=True, load_default=None, validate=validate.Length(max=FINGERPRINT_MAX)
    )


class VoteSchema(Schema):
    """The caller's own vote."""

    rating = fields.Int(
        required=True, validate=validate.OneOf(list(range(RATING_MIN, RATING_MAX + 1)))
    )
    dish_ids = fields.List(fields.Int(), required=True)
    updated_at = fields.DateTime(required=True, allow_none=True)


class DishChoiceSchema(Schema):
    id = fields.Int(required=True)
    name = fields.Str(required=True)
    image_url = fields.Str(required=True, allow_none=True)


class DishGroupSchema(Schema):
    category_id = fields.Int(required=True)
    label = fields.Str(required=True)
    dishes = fields.List(fields.Nested(DishChoiceSchema), required=True)


class VoteStateSchema(Schema):
    vote = fields.Nested(VoteSchema, allow_none=True, required=True)
    dish_groups = fields.List(fields.Nested(DishGroupSchema), required=True)
    voting_open = fields.Bool(required=True)
    service_days = fields.List(
        fields.Date(), required=True,
        metadata={'description': "Days the site published a menu, up to today, latest first"},
    )
