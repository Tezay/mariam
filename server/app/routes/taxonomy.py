from flask_smorest import Blueprint

from ..models import CertificationCategory, DietaryTagCategory
from ..schemas.taxonomy import TaxonomySchema
from ..security import limiter

taxonomy_bp = Blueprint(
    'taxonomy', __name__,
    description="Dietary tags and certifications"
)


@taxonomy_bp.route('', methods=['GET'])
@taxonomy_bp.doc(security=[])
@limiter.limit("30 per minute")
@taxonomy_bp.response(200, TaxonomySchema)
def get_taxonomy():
    """The dietary tags and certifications, by category."""
    tag_categories = DietaryTagCategory.query.order_by(
        DietaryTagCategory.sort_order
    ).all()
    cert_categories = CertificationCategory.query.order_by(
        CertificationCategory.sort_order
    ).all()

    return {
        'dietary_tag_categories': [c.to_dict() for c in tag_categories],
        'certification_categories': [c.to_dict() for c in cert_categories],
    }
