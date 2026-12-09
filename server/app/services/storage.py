import io
import json
import logging
import os
import uuid
from datetime import UTC, datetime

import boto3
import pillow_heif
from botocore.exceptions import ClientError
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

pillow_heif.register_heif_opener()


class StorageService:
    ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif'}
    HEIC_EXTENSIONS = {'heic', 'heif'}
    MAX_FILE_SIZE = 5 * 1024 * 1024

    # Web-safe output formats and their MIME types (content type is derived from
    # the decoded image, never from the client-supplied header).
    _FORMAT_CONTENT_TYPE = {
        'JPEG': 'image/jpeg',
        'PNG': 'image/png',
        'WEBP': 'image/webp',
        'GIF': 'image/gif',
    }

    def __init__(self, app=None):
        self.client = None
        self.bucket = None
        self.public_url = None
        if app:
            self.init_app(app)

    def init_app(self, app):
        endpoint_url = app.config.get('S3_ENDPOINT_URL')
        access_key = app.config.get('S3_ACCESS_KEY_ID')
        secret_key = app.config.get('S3_SECRET_ACCESS_KEY')
        region = app.config.get('S3_REGION')
        self.bucket = app.config.get('S3_BUCKET_NAME', 'mariam-uploads')
        self.public_url = app.config.get('S3_PUBLIC_URL', '').rstrip('/')

        if not all([endpoint_url, access_key, secret_key]):
            app.logger.warning(
                "S3 storage not configured — image uploads will be disabled. "
                "Set S3_ENDPOINT_URL, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY to enable."
            )
            return

        self.client = boto3.client(
            's3',
            endpoint_url=endpoint_url,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
        )

        # A fresh development store has no bucket yet.
        self._ensure_bucket()

        app.logger.info(f"S3 storage configured (bucket: {self.bucket})")


    @property
    def is_configured(self) -> bool:
        return self.client is not None


    def upload_file(self, file_data, filename, prefix='uploads', content_type=None):
        """Returns {'key', 'url'}, or None when the upload fails."""
        if not self.is_configured:
            return None

        key = self._generate_key(prefix, filename)

        # Each key is new (`_generate_key`): a file never changes under its address.
        extra_args = {'ACL': 'public-read', 'CacheControl': 'public, max-age=31536000, immutable'}
        if content_type:
            extra_args['ContentType'] = content_type

        try:
            self.client.put_object(
                Bucket=self.bucket,
                Key=key,
                Body=file_data,
                **extra_args,
            )
            return {
                'key': key,
                'url': self.get_public_url(key),
            }
        except ClientError as e:
            logger.error('S3 upload failed: %s', e)
            return None

    def read_file(self, key) -> bytes | None:
        if not self.is_configured or not key:
            return None
        try:
            return self.client.get_object(Bucket=self.bucket, Key=key)['Body'].read()
        except ClientError:
            return None

    def delete_file(self, key):
        if not self.is_configured or not key:
            return False

        try:
            self.client.delete_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError:
            return False

    def delete_files(self, keys):
        if not self.is_configured or not keys:
            return False

        objects = [{'Key': k} for k in keys if k]
        try:
            # S3 deletes at most 1,000 objects a request.
            for start in range(0, len(objects), 1000):
                self.client.delete_objects(
                    Bucket=self.bucket,
                    Delete={'Objects': objects[start:start + 1000]},
                )
            return True
        except ClientError:
            return False

    def get_public_url(self, key):
        if self.public_url:
            return f"{self.public_url}/{key}"
        endpoint = self.client._endpoint.host
        return f"{endpoint}/{self.bucket}/{key}"


    @classmethod
    def validate_image(cls, filename, content_length=None):
        """Returns (is_valid, error_message), the message being for the user."""
        if not filename:
            return False, "Nom de fichier manquant"

        ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
        if ext not in cls.ALLOWED_EXTENSIONS:
            return False, f"Type de fichier non autorisé. Formats acceptés : {', '.join(cls.ALLOWED_EXTENSIONS)}"

        if content_length and content_length > cls.MAX_FILE_SIZE:
            max_mb = cls.MAX_FILE_SIZE // (1024 * 1024)
            return False, f"Fichier trop volumineux (max {max_mb} MB)"

        return True, None

    @classmethod
    def process_image(cls, file_data, filename, content_type=None, max_size=None):
        """Validate and re-encode an uploaded image through Pillow.

        Decoding rejects non-images (a fake ``.jpg`` that is really HTML/SVG) and
        neutralizes polyglot files; re-encoding strips EXIF and any trailing
        payload. The returned content type is derived from the decoded image, not
        from the client-supplied ``content_type``, kept only for signature
        compatibility. HEIC/HEIF are converted to JPEG. With `max_size`, the image
        keeps its first frame only and its longer side is brought down to it.

        Raises ValueError when the bytes do not decode as an image.
        """
        try:
            img = Image.open(io.BytesIO(file_data))
            img.load()
        except Exception as exc:
            raise ValueError('Fichier image invalide ou corrompu') from exc

        base = filename.rsplit('.', 1)[0] if '.' in filename else filename

        # Preserve animation (GIF/WebP): re-encoding frames is error-prone, so
        # keep the validated bytes but force the correct content type.
        if getattr(img, 'is_animated', False) and not max_size:
            fmt = (img.format or 'GIF').upper()
            content_type = cls._FORMAT_CONTENT_TYPE.get(fmt, 'application/octet-stream')
            return file_data, f'{base}.{fmt.lower()}', content_type

        img = ImageOps.exif_transpose(img)
        if max_size:
            img.thumbnail((max_size, max_size))
        has_alpha = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)

        output = io.BytesIO()
        if has_alpha:
            img.convert('RGBA').save(output, format='PNG', optimize=True)
            return output.getvalue(), f'{base}.png', 'image/png'

        img.convert('RGB').save(output, format='JPEG', quality=90, optimize=True)
        return output.getvalue(), f'{base}.jpg', 'image/jpeg'


    def _ensure_bucket(self):
        try:
            self.client.head_bucket(Bucket=self.bucket)
        except ClientError:
            try:
                self.client.create_bucket(Bucket=self.bucket)
                # The pages link to the images directly.
                self.client.put_bucket_policy(
                    Bucket=self.bucket,
                    Policy=json.dumps({
                        "Version": "2012-10-17",
                        "Statement": [{
                            "Sid": "PublicRead",
                            "Effect": "Allow",
                            "Principal": "*",
                            "Action": ["s3:GetObject"],
                            "Resource": [f"arn:aws:s3:::{self.bucket}/*"],
                        }],
                    }),
                )
            except ClientError as e:
                logger.warning('Could not create the S3 bucket: %s', e)

    def _generate_key(self, prefix, filename):
        ext = os.path.splitext(filename)[1].lower() if filename else '.jpg'
        unique = uuid.uuid4().hex[:12]
        date_prefix = datetime.now(UTC).strftime('%Y/%m')
        return f"{prefix}/{date_prefix}/{unique}{ext}"


storage = StorageService()
