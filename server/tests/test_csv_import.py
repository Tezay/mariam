"""CSV import: upload, confirmation, dishes created in the catalog."""
import io
from datetime import timedelta

import pytest

from app.extensions import db
from app.models import DishCatalog, ImportSession, Menu, MenuCategory, User
from app.models.taxonomy import (
    Certification,
    CertificationCategory,
    CertificationKeyword,
    DietaryTag,
    DietaryTagCategory,
    DietaryTagKeyword,
)
from app.services.csv_import import label_finder
from app.utils.time import paris_today
from conftest import auth_headers, get_token, make_category, make_restaurant, make_user, own_site


def _site(client, token):
    """The address of the caller's own site."""
    return own_site(client, token)[1]


def _upload_csv(client, token, content='Plat principal\nPoulet rôti, Riz pilaf\n'):
    return client.post(
        f'{_site(client, token)}/menu-imports',
        data={'file': (io.BytesIO(content.encode('utf-8')), 'menus.csv')},
        content_type='multipart/form-data',
        headers=auth_headers(token),
    )


class TestMenuImport:
    def _open(self, app, client, content='Plat principal\nPoulet rôti, Riz pilaf\n', name='menus.csv'):
        rid = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, rid)
        if isinstance(content, str):
            content = content.encode()
        upload = client.post(
            f'{_site(client, token)}/menu-imports',
            data={'file': (io.BytesIO(content), name)},
            content_type='multipart/form-data', headers=auth_headers(token),
        )
        return rid, token, category_id, upload

    def _send(self, client, token, import_id, step, mapping):
        return client.post(
            f'{_site(client, token)}/menu-imports/{import_id}/{step}',
            json={'column_mapping': mapping, 'start_date': paris_today().isoformat()},
            headers=auth_headers(token),
        )

    def test_the_columns_are_read_and_matched_to_the_categories(self, app, client):
        _, _, category_id, upload = self._open(app, client)

        assert upload.status_code == 201
        assert upload.get_json() | {'id': ''} == {
            'id': '', 'columns': ['Plat principal'],
            'suggested_mapping': {'Plat principal': category_id},
        }

    def test_each_row_becomes_the_menu_of_a_day(self, app, client):
        _, token, category_id, upload = self._open(
            app, client, 'Plat principal\nPoulet rôti, Riz pilaf\nPoisson\n'
        )
        mapping = {'Plat principal': category_id}

        preview = self._send(client, token, upload.get_json()['id'], 'preview', mapping).get_json()
        done = self._send(client, token, upload.get_json()['id'], 'confirm', mapping)

        assert [menu['has_duplicate'] for menu in preview['menus']] == [False, False]
        assert done.get_json() == {'imported_count': 2, 'replaced_count': 0}
        menus = Menu.query.order_by(Menu.date).all()
        assert [menu.date - paris_today() for menu in menus] == [timedelta(0), timedelta(days=1)]
        assert [item.dish.name for item in menus[0].items] == ['Poulet rôti', 'Riz pilaf']
        assert [menu.status for menu in menus] == ['draft', 'draft']

    def test_the_same_file_again_replaces_and_reuses_its_dishes(self, app, client):
        _, token, category_id, upload = self._open(app, client)
        mapping = {'Plat principal': category_id}
        self._send(client, token, upload.get_json()['id'], 'confirm', mapping)
        again = _upload_csv(client, token).get_json()['id']

        preview = self._send(client, token, again, 'preview', mapping).get_json()
        done = self._send(client, token, again, 'confirm', mapping)

        assert [menu['has_duplicate'] for menu in preview['menus']] == [True]
        assert done.get_json() == {'imported_count': 0, 'replaced_count': 1}
        assert DishCatalog.query.count() == 2

    def test_a_row_may_be_shorter_or_longer_than_the_header(self, app, client):
        _, token, category_id, upload = self._open(
            app, client, 'Plat principal;Dessert\nPoulet\nPoisson;Tarte;en trop\n'
        )

        res = self._send(client, token, upload.get_json()['id'], 'confirm', {
            'Plat principal': category_id,
            'Dessert': make_category(app, own_site(client, token)[0], label='Dessert'),
        })

        assert res.get_json() == {'imported_count': 2, 'replaced_count': 0}
        assert {dish.name for dish in DishCatalog.query} == {'Poulet', 'Poisson', 'Tarte'}

    @pytest.mark.parametrize('content, name', [
        (b'PK\x03\x04 cut short', 'menus.xlsx'),
        (b'\xd0\xcf\x11\xe0', 'menus.xls'),
        (b'', 'menus.csv'),
    ])
    def test_a_file_that_cannot_be_read_is_refused(self, app, client, content, name):
        *_, upload = self._open(app, client, content, name)

        assert upload.status_code == 422
        assert upload.get_json()['code'] == 'file_invalid'

    def test_dishes_go_to_a_category_of_the_site_that_carries_some(self, app, client):
        rid, token, parent, upload = self._open(app, client)
        db.session.add(MenuCategory(restaurant_id=rid, parent_id=parent, label='Viandes', order=0))
        db.session.commit()
        foreign = make_category(app, make_restaurant(app, 'RU B', 'RU_B'))

        for category_id in (parent, foreign, 999999):
            for step in ('preview', 'confirm'):
                res = self._send(
                    client, token, upload.get_json()['id'], step, {'Plat principal': category_id}
                )
                assert (res.status_code, res.get_json()['code']) == (422, 'category_invalid')

    def test_a_name_too_long_for_a_dish_is_refused(self, app, client):
        _, token, category_id, upload = self._open(app, client, f"Plat principal\n{'x' * 201}\n")

        res = self._send(
            client, token, upload.get_json()['id'], 'confirm', {'Plat principal': category_id}
        )

        assert (res.status_code, res.get_json()['code']) == (422, 'import_invalid')


class TestLabelsFound:
    @pytest.mark.parametrize('name, tags, certifications', [
        ('Dos de cabillaud', [], []),
        ('Tarte aux abricots', [], []),
        ('Spaghetti bolognaise', [], []),
        ('Yaourt AB', [], ['ab']),
        ('Curry sp', ['no_pork'], []),
        ('Lasagnes végétariennes', ['vegetarian'], []),
        ('Curry🌱', ['vegetarian'], []),
        ('🌱Salade', ['vegetarian'], []),
    ])
    def test_a_keyword_starts_a_word_and_a_short_one_is_the_whole_word(
        self, app, name, tags, certifications
    ):
        _seed_vegetarian_tag(app)
        db.session.add_all([
            DietaryTag(id='no_pork', label='Sans porc', icon='ban', color='#000',
                       category_id='regime'),
            DietaryTagKeyword(tag_id='no_pork', keyword='sp'),
            DietaryTagKeyword(tag_id='vegetarian', keyword='🌱'),
            CertificationCategory(id='officiel', name='Officiel'),
            Certification(id='ab', name='AB', official_name='Agriculture Biologique', issuer='État',
                          scheme_type='public', jurisdiction='france', logo_filename='ab.svg',
                          category_id='officiel'),
            CertificationKeyword(certification_id='ab', keyword='ab'),
        ])
        db.session.commit()

        assert label_finder()(name) == {'tags': tags, 'certifications': certifications}


def _upload_catalog(client, token, content, filename='plats.csv'):
    return client.post(
        f'{_site(client, token)}/dish-imports',
        data={'file': (io.BytesIO(content.encode('utf-8')), filename)},
        content_type='multipart/form-data',
        headers=auth_headers(token),
    )


def _seed_vegetarian_tag(app):
    db.session.add(DietaryTagCategory(id='regime', name='Régime'))
    db.session.add(DietaryTag(id='vegetarian', label='Végétarien', icon='leaf',
                              color='#22c55e', category_id='regime'))
    db.session.add(DietaryTagKeyword(tag_id='vegetarian', keyword='végétarien'))
    db.session.commit()


class TestCatalogImportUpload:
    def test_upload_parses_and_suggests_name_column(self, app, client):
        make_restaurant(app)
        make_user(app)
        token = get_token(client)
        res = _upload_catalog(client, token, 'Nom du plat;Tags\nPoulet rôti;épicé\n')
        assert res.status_code == 201
        data = res.get_json()
        assert data['columns'] == ['Nom du plat', 'Tags']
        assert data['suggested_name_column'] == 'Nom du plat'
        assert data['id']


class TestCatalogImportPreview:
    def test_category_required(self, app, client):
        make_restaurant(app)
        make_user(app)
        token = get_token(client)
        file_id = _upload_catalog(client, token, 'Nom\nPoulet rôti\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/preview', json={
            'name_column': 'Nom',
        }, headers=auth_headers(token))
        # Required outside a Mariam export only: the route refuses, not the schema.
        assert res.status_code == 422

    def test_preview_flags_existing_duplicate(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        client.post(f'{_site(client, token)}/dishes', json={'name': 'Poulet rôti', 'category_id': category_id},
                    headers=auth_headers(token))
        file_id = _upload_catalog(client, token, 'Nom\nPoulet rôti\nRiz pilaf\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/preview', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        assert res.status_code == 200
        data = res.get_json()
        assert data['total'] == 2
        assert data['new_count'] == 1
        assert data['duplicate_count'] == 1
        dup = next(d for d in data['dishes'] if d['name'] == 'Poulet rôti')
        assert dup['is_duplicate'] is True

    def test_preview_flags_intra_file_duplicate(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom\nPoulet rôti\npoulet roti\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/preview', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        # A normalised duplicate of « Poulet rôti ».
        assert res.get_json()['new_count'] == 1

    def test_preview_auto_detects_tags_from_name(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        _seed_vegetarian_tag(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom\nLasagnes végétarien\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/preview', json={
            'name_column': 'Nom', 'category_id': category_id,
            'auto_detect_tags': True,
        }, headers=auth_headers(token))
        assert 'vegetarian' in res.get_json()['dishes'][0]['tags']

    def test_preview_scans_tag_column(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        _seed_vegetarian_tag(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom;Régime\nLasagnes;végétarien\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/preview', json={
            'name_column': 'Nom', 'tag_columns': ['Régime'], 'category_id': category_id,
            'auto_detect_tags': False,
        }, headers=auth_headers(token))
        assert 'vegetarian' in res.get_json()['dishes'][0]['tags']


class TestCatalogImportConfirm:
    def test_confirm_creates_dishes(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom\nPoulet rôti\nRiz pilaf\n').get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{file_id}/confirm', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        assert res.status_code == 200
        assert res.get_json() == {'created_count': 2, 'skipped_count': 0}
        dishes = client.get(f'{_site(client, token)}/dishes', headers=auth_headers(token)).get_json()['items']
        assert {d['name'] for d in dishes} == {'Poulet rôti', 'Riz pilaf'}
        assert all(d['category_id'] == category_id for d in dishes)

    def test_confirm_skips_duplicates_and_is_idempotent(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        content = 'Nom\nPoulet rôti\nRiz pilaf\n'

        first = _upload_catalog(client, token, content).get_json()['id']
        client.post(f'{_site(client, token)}/dish-imports/{first}/confirm', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))

        second = _upload_catalog(client, token, content).get_json()['id']
        res = client.post(f'{_site(client, token)}/dish-imports/{second}/confirm', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        assert res.get_json() == {'created_count': 0, 'skipped_count': 2}
        dishes = client.get(f'{_site(client, token)}/dishes', headers=auth_headers(token)).get_json()['items']
        assert len(dishes) == 2

    def test_confirm_attaches_detected_tags(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        _seed_vegetarian_tag(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom\nLasagnes végétarien\n').get_json()['id']
        client.post(f'{_site(client, token)}/dish-imports/{file_id}/confirm', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        dish = client.get(f'{_site(client, token)}/dishes', headers=auth_headers(token)).get_json()['items'][0]
        assert [t['id'] for t in dish['tags']] == ['vegetarian']

    def test_confirm_writes_audit_log(self, app, client):
        restaurant_id = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        category_id = make_category(app, restaurant_id)
        file_id = _upload_catalog(client, token, 'Nom\nPoulet rôti\n').get_json()['id']
        client.post(f'{_site(client, token)}/dish-imports/{file_id}/confirm', json={
            'name_column': 'Nom', 'category_id': category_id,
        }, headers=auth_headers(token))
        from app.models import AuditLog
        assert AuditLog.query.filter_by(action='catalog_import').count() == 1


class TestCatalogImportTenantIsolation:
    def test_cannot_import_into_other_restaurant_category(self, app, client):
        rid_a = make_restaurant(app, name='RU A', code='RU_A')
        rid_b = make_restaurant(app, name='RU B', code='RU_B')
        make_user(app, email='a@mariam.app', restaurant_id=rid_a)
        make_user(app, email='b@mariam.app', restaurant_id=rid_b)
        category_a = make_category(app, rid_a)
        token_b = get_token(client, email='b@mariam.app')
        file_id = _upload_catalog(client, token_b, 'Nom\nPoulet rôti\n').get_json()['id']
        # B names one of A's categories.
        res = client.post(f'{_site(client, token_b)}/dish-imports/{file_id}/confirm', json={
            'name_column': 'Nom', 'category_id': category_a,
        }, headers=auth_headers(token_b))
        assert res.status_code == 422


class TestCatalogExportRoundTrip:
    """Exporting, then importing into an empty catalog, restores everything."""

    def _export(self, app, client):
        rid = make_restaurant(app)
        make_user(app)
        token = get_token(client)
        _seed_vegetarian_tag(app)
        parent = MenuCategory(restaurant_id=rid, label='Plat principal', order=0)
        db.session.add(parent)
        db.session.commit()
        child = MenuCategory(restaurant_id=rid, parent_id=parent.id, label='Viandes', order=0)
        dessert = MenuCategory(restaurant_id=rid, label='Desserts', order=1)
        db.session.add_all([child, dessert])
        db.session.commit()

        client.post(f'{_site(client, token)}/dishes', json={
            'name': 'Bœuf bourguignon', 'category_id': child.id, 'tag_ids': ['vegetarian'],
        }, headers=auth_headers(token))
        client.post(f'{_site(client, token)}/dishes', json={
            'name': 'Tarte aux pommes', 'category_id': dessert.id,
        }, headers=auth_headers(token))
        client.post(f'{_site(client, token)}/dishes', json={
            'name': '=SOMME(A1:A2)', 'category_id': dessert.id,
        }, headers=auth_headers(token))

        csv_body = client.get(
            f'{_site(client, token)}/dishes/export', headers=auth_headers(token)
        ).get_data(as_text=True)

        DishCatalog.query.filter_by(restaurant_id=rid).delete()
        MenuCategory.query.filter_by(restaurant_id=rid).delete()
        db.session.commit()
        return token, csv_body

    def test_reimport_restores_dishes_categories_and_labels(self, app, client):
        token, csv_body = self._export(app, client)
        assert "\n'=SOMME(A1:A2);" in csv_body

        upload = _upload_catalog(client, token, csv_body, 'catalogue.csv').get_json()
        assert upload['is_catalog_export'] is True
        assert sorted(upload['category_paths']) == ['Desserts', 'Plat principal › Viandes']

        mapping = {path: 'create' for path in upload['category_paths']}
        preview = client.post(f'{_site(client, token)}/dish-imports/{upload["id"]}/preview', json={
            'category_map': mapping,
        }, headers=auth_headers(token)).get_json()
        assert preview['new_count'] == 3
        assert sorted(preview['categories_to_create']) == ['Desserts', 'Plat principal › Viandes']

        result = client.post(f'{_site(client, token)}/dish-imports/{upload["id"]}/confirm', json={
            'category_map': mapping,
        }, headers=auth_headers(token))
        assert result.get_json()['created_count'] == 3

        dishes = client.get(f'{_site(client, token)}/dishes', headers=auth_headers(token)).get_json()['items']
        restored = {dish['name']: dish for dish in dishes}
        assert sorted(restored) == ['=SOMME(A1:A2)', 'Bœuf bourguignon', 'Tarte aux pommes']
        assert [tag['id'] for tag in restored['Bœuf bourguignon']['tags']] == ['vegetarian']

        again = client.get(f'{_site(client, token)}/dishes/export', headers=auth_headers(token))
        assert again.get_data(as_text=True) == csv_body

    def test_mapping_to_an_existing_category_creates_nothing(self, app, client):
        token, csv_body = self._export(app, client)
        rid, _ = own_site(client, token)
        target = make_category(app, rid, label='Tout venant')

        upload = _upload_catalog(client, token, csv_body, 'catalogue.csv').get_json()
        mapping = {path: str(target) for path in upload['category_paths']}
        client.post(f'{_site(client, token)}/dish-imports/{upload["id"]}/confirm', json={
            'category_map': mapping,
        }, headers=auth_headers(token))

        labels = {c.label for c in MenuCategory.query.filter_by(restaurant_id=rid).all()}
        assert labels == {'Tout venant'}
        dishes = client.get(f'{_site(client, token)}/dishes', headers=auth_headers(token)).get_json()['items']
        assert {dish['category_id'] for dish in dishes} == {target}


class TestImportScope:
    def test_an_import_closes_only_where_and_as_it_was_opened(self, app, client):
        rid = make_restaurant(app)
        user_id = make_user(app)
        token = get_token(client)
        import_id = _upload_csv(client, token).get_json()['id']

        as_dishes = client.post(
            f'{_site(client, token)}/dish-imports/{import_id}/preview',
            json={'name_column': 'Plat principal', 'category_id': make_category(app, rid)},
            headers=auth_headers(token),
        )
        assert as_dishes.status_code == 404
        assert as_dishes.get_json()['code'] == 'import_not_found'
        other = make_restaurant(app, name='RU B', code='RU_B')
        assert ImportSession.get_valid(import_id, user_id, other, 'menus') is None
        assert ImportSession.get_valid(import_id, user_id, rid, 'menus') is not None

    def test_deleting_its_account_deletes_it(self, app, client):
        make_restaurant(app)
        user_id = make_user(app)
        _upload_csv(client, get_token(client))

        db.session.delete(db.session.get(User, user_id))
        db.session.commit()

        assert ImportSession.query.count() == 0
