"""Upload hardening tests for StorageService.process_image."""
import io

import pytest
from botocore.exceptions import EndpointConnectionError
from PIL import Image

from app.extensions import db
from app.models import DishCatalog
from app.services.storage import StorageService, storage
from conftest import auth_headers, get_token, make_category, make_restaurant, make_user, site_path


def _jpeg_with_exif(caption='SECRET_CAPTION'):
    img = Image.new('RGB', (12, 12), 'red')
    exif = img.getexif()
    exif[0x010e] = caption  # ImageDescription
    buf = io.BytesIO()
    img.save(buf, format='JPEG', exif=exif)
    return buf.getvalue()


class TestProcessImage:
    def test_rejects_non_image(self):
        with pytest.raises(ValueError):
            StorageService.process_image(b'<html><script>x</script></html>', 'evil.jpg', 1200)

    def test_rejects_fake_extension(self):
        # A .png that is actually text must be rejected, not trusted by extension.
        with pytest.raises(ValueError):
            StorageService.process_image(b'not really a png', 'fake.png', 1200)

    def test_jpeg_reencoded_strips_exif(self):
        data, filename, content_type = StorageService.process_image(
            _jpeg_with_exif(), 'p.jpg', 1200
        )
        assert content_type == 'image/jpeg'
        assert filename.endswith('.jpg')
        assert b'SECRET_CAPTION' not in data

    def test_content_type_derived_not_trusted(self):
        data, filename, content_type = StorageService.process_image(
            _jpeg_with_exif(), 'photo.png', 1200
        )
        assert content_type == 'image/jpeg'

    def test_alpha_preserved_as_png(self):
        buf = io.BytesIO()
        Image.new('RGBA', (10, 10), (0, 0, 0, 0)).save(buf, format='PNG')
        data, filename, content_type = StorageService.process_image(
            buf.getvalue(), 'logo.png', 1200
        )
        assert content_type == 'image/png'
        assert filename.endswith('.png')



class _Bucket:
    def __init__(self):
        self.objects = []

    def put_object(self, **params):
        self.objects.append(params)


@pytest.fixture
def bucket(monkeypatch):
    """The uploads the routes send, in place of S3."""
    fake = _Bucket()
    monkeypatch.setattr(storage, 'client', fake)
    monkeypatch.setattr(storage, 'get_public_url', lambda key: f'https://cdn/{key}')
    return fake.objects


def _photo(width=4000, height=3000):
    buf = io.BytesIO()
    Image.new('RGB', (width, height), 'red').save(buf, format='JPEG')
    return (io.BytesIO(buf.getvalue()), 'photo.jpg')


def _stored_size(upload):
    return Image.open(io.BytesIO(upload['Body'])).size


def test_a_news_photo_is_stored_at_most_2000_pixels_wide(app, client, bucket):
    rid = make_restaurant(app)
    make_user(app, restaurant_id=rid)
    headers = auth_headers(get_token(client))
    news = client.post(
        f'{site_path(rid)}/news', json={'title': 'Soirée', 'description': ''}, headers=headers
    ).get_json()

    res = client.post(f"{site_path(rid)}/news/{news['id']}/images", data={'file': _photo()},
                      headers=headers, content_type='multipart/form-data')

    assert res.status_code == 201, res.get_json()
    assert _stored_size(bucket[0]) == (2000, 1500)
    assert bucket[0]['CacheControl'] == 'public, max-age=31536000, immutable'


def test_a_dish_photo_is_stored_at_most_1200_pixels_wide(app, client, bucket):
    rid = make_restaurant(app)
    make_user(app, restaurant_id=rid)
    headers = auth_headers(get_token(client))
    dish = client.post(
        f'{site_path(rid)}/dishes',
        json={'name': 'Gratin', 'category_id': make_category(app, restaurant_id=rid)},
        headers=headers,
    ).get_json()

    res = client.put(f"{site_path(rid)}/dishes/{dish['id']}/image", data={'file': _photo()},
                     headers=headers, content_type='multipart/form-data')

    assert res.status_code == 200, res.get_json()
    assert _stored_size(bucket[0]) == (1200, 900)


def test_two_uploads_never_share_an_address(bucket):
    storage.upload_file(b'data', 'photo.jpg', prefix='events/1', content_type='image/jpeg')
    storage.upload_file(b'data', 'photo.jpg', prefix='events/1', content_type='image/jpeg')

    assert bucket[0]['Key'] != bucket[1]['Key']


def test_a_store_out_of_reach_does_not_fail_a_deletion_already_saved(app, client, monkeypatch):
    class Unreachable:
        def delete_object(self, **_):
            raise EndpointConnectionError(endpoint_url='https://s3.test')

    rid = make_restaurant(app)
    category = make_category(app, rid)
    make_user(app)
    headers = auth_headers(get_token(client))
    created = client.post(
        f'{site_path(rid)}/dishes', json={'name': 'Curry', 'category_id': category}, headers=headers
    ).get_json()
    db.session.get(DishCatalog, created['id']).storage_key = 'dishes/curry.jpg'
    db.session.commit()
    monkeypatch.setattr(storage, 'client', Unreachable())

    gone = client.delete(f'{site_path(rid)}/dishes/{created["id"]}', headers=headers)

    assert gone.status_code == 204
