from flask_smorest import Blueprint

from ..pagination import paginate
from ..schemas.servings import ServingListSchema, ServingQuerySchema
from ..security import limiter, public_limit
from ..services.dish_search import servings
from ..utils.time import paris_now
from .scope import finish_public_read

servings_bp = Blueprint(
    'servings', __name__, description="Where and when a dish is served in the coming days"
)
servings_bp.after_request(finish_public_read)


@servings_bp.route('', methods=['GET'])
@servings_bp.doc(security=[])
@limiter.limit(public_limit)
@servings_bp.arguments(ServingQuerySchema, location='query')
@servings_bp.response(200, ServingListSchema)
def search_servings(query):
    """Search the dishes of the published menus of the next 30 days.

    Each match is a dish on a day at a site, soonest first.
    """
    return paginate(servings(query, paris_now().date()), query['page'], query['per_page'])
