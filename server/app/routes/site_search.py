from flask_smorest import Blueprint

from ..pagination import paginate
from ..schemas.site_search import SiteResultListSchema, SiteSearchQuerySchema
from ..security import limiter, public_limit
from ..services.site_search import search_query, serving, site_results
from ..utils.time import paris_now
from .scope import finish_public_read

site_search_bp = Blueprint(
    'site_search', __name__, description="Every active site, searched and filtered"
)
site_search_bp.after_request(finish_public_read)


@site_search_bp.route('', methods=['GET'])
@site_search_bp.doc(security=[])
@limiter.limit(public_limit)
@site_search_bp.arguments(SiteSearchQuerySchema, location='query')
@site_search_bp.response(200, SiteResultListSchema)
def search_sites(query):
    """Search the active sites of every active organization.

    Each site comes with its status at the time of the request and the main
    dishes of today's menu. Filters of one kind widen the search, except
    `service`; different kinds narrow it.
    """
    now = paris_now()
    rows = search_query(query, now.date())
    if query.get('open_now'):
        rows = serving(rows.all(), now)
    body, headers = paginate(rows, query['page'], query['per_page'])
    body['items'] = site_results(body['items'], now)
    return body, headers
