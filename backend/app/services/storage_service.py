"""Servicio de almacenamiento en Supabase Storage con procesamiento de imágenes Pillow."""

from dataclasses import dataclass
import io
import mimetypes
from pathlib import Path
import threading
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError
from supabase import Client, create_client

from app.core.config import settings


@dataclass(slots=True, frozen=True)
class PruebaProcesada:
    """Resultado de subir una foto de prueba (miniatura + marca de agua)."""

    miniatura_path: str
    marca_agua_path: str
    url_miniatura: str
    url_marca_agua: str


@dataclass(slots=True, frozen=True)
class ArchivoPrivadoSubido:
    """Resultado de subir un archivo al bucket privado de sesiones."""

    path: str
    signed_url: str


class StorageServiceError(RuntimeError):
    """Error controlado durante el procesamiento o subida de archivos."""


class StorageService:
    """Gestiona optimización, marcas de agua y almacenamiento en Supabase Storage."""

    PUBLIC_BUCKET = "publico"
    PRIVATE_BUCKET = "sesiones"
    WATERMARK_TEXT = "jhophoto_grapy"

    def __init__(self, client: Client | None = None) -> None:
        self._client = client
        self._client_lock = threading.Lock()

    @staticmethod
    def _normalize_supabase_url(raw_url: str) -> str:
        """Normaliza SUPABASE_URL eliminando sufijos como /rest/v1 si están presentes."""
        cleaned = raw_url.strip().rstrip("/")
        if not cleaned:
            return ""
        parsed = urlparse(cleaned)
        path = parsed.path.rstrip("/")
        if path.endswith("/rest/v1"):
            path = path[: -len("/rest/v1")]
        return f"{parsed.scheme}://{parsed.netloc}{path}".rstrip("/")

    @property
    def client(self) -> Client:
        """Obtiene o inicializa de forma perezosa y thread-safe el cliente de Supabase."""
        if self._client is None:
            with self._client_lock:
                if self._client is None:
                    supabase_url = self._normalize_supabase_url(settings.SUPABASE_URL)
                    service_key = settings.SUPABASE_SERVICE_KEY.strip()
                    if not supabase_url or not service_key:
                        raise StorageServiceError(
                            "SUPABASE_URL y SUPABASE_SERVICE_KEY deben estar configurados."
                        )
                    self._client = create_client(supabase_url, service_key)
        return self._client

    @staticmethod
    def _open_image(image_bytes: bytes) -> Image.Image:
        """Abre bytes de imagen aplicando corrección de orientación EXIF."""
        if not image_bytes:
            raise StorageServiceError("El archivo de imagen está vacío.")
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                transposed = ImageOps.exif_transpose(img)
                return transposed.copy()
        except (UnidentifiedImageError, OSError) as exc:
            raise StorageServiceError("El archivo proporcionado no es una imagen válida.") from exc

    @staticmethod
    def _to_rgb(image: Image.Image) -> Image.Image:
        """Convierte cualquier modo de imagen a RGB preservando fondo blanco si hay alfa."""
        if image.mode == "RGB":
            return image
        if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
            rgba = image.convert("RGBA")
            background = Image.new("RGB", rgba.size, (255, 255, 255))
            background.paste(rgba, mask=rgba.split()[3])
            return background
        return image.convert("RGB")

    @staticmethod
    def _encode_webp(image: Image.Image, *, quality: int = 85) -> bytes:
        """Codifica una imagen PIL en formato WebP optimizado en memoria."""
        buffer = io.BytesIO()
        rgb_image = StorageService._to_rgb(image)
        rgb_image.save(buffer, format="WEBP", quality=quality, method=6)
        return buffer.getvalue()

    @staticmethod
    def _resize_proportional(image: Image.Image, max_dimension: int) -> Image.Image:
        """Redimensiona proporcionalmente si supera max_dimension en ancho o alto."""
        width, height = image.size
        if max(width, height) <= max_dimension:
            return image.copy()
        resized = image.copy()
        resized.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
        return resized

    @staticmethod
    def _load_watermark_font(font_size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
        """Carga una fuente TrueType legible o usa la fuente por defecto escalada."""
        candidate_fonts = (
            "arial.ttf",
            "DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        )
        for font_path in candidate_fonts:
            try:
                return ImageFont.truetype(font_path, size=font_size)
            except OSError:
                continue
        return ImageFont.load_default(size=font_size)

    @classmethod
    def _apply_diagonal_watermark(cls, image: Image.Image) -> Image.Image:
        """Aplica una marca de agua diagonal semitransparente repetida sobre la imagen."""
        base_rgba = image.convert("RGBA")
        width, height = base_rgba.size

        # Lienzo ampliado para cubrir toda la imagen tras la rotación diagonal
        diagonal = int((width**2 + height**2) ** 0.5)
        overlay_size = max(diagonal, 1)
        text_layer = Image.new("RGBA", (overlay_size, overlay_size), (0, 0, 0, 0))
        draw = ImageDraw.Draw(text_layer)

        font_size = max(20, min(width, height) // 16)
        font = cls._load_watermark_font(font_size)

        bbox = draw.textbbox((0, 0), cls.WATERMARK_TEXT, font=font)
        text_width = max(bbox[2] - bbox[0], 1)
        text_height = max(bbox[3] - bbox[1], 1)

        step_x = int(text_width * 1.65)
        step_y = int(text_height * 3.2)

        for row_idx, y in enumerate(range(0, overlay_size + step_y, step_y)):
            offset_x = (step_x // 2) if (row_idx % 2 == 1) else 0
            for x in range(-step_x + offset_x, overlay_size + step_x, step_x):
                # Sombra sutil oscura + texto blanco semitransparente para legibilidad universal
                draw.text((x + 2, y + 2), cls.WATERMARK_TEXT, font=font, fill=(0, 0, 0, 50))
                draw.text((x, y), cls.WATERMARK_TEXT, font=font, fill=(255, 255, 255, 85))

        rotated = text_layer.rotate(30, resample=Image.Resampling.BICUBIC, expand=False)
        crop_left = (overlay_size - width) // 2
        crop_top = (overlay_size - height) // 2
        cropped_overlay = rotated.crop(
            (crop_left, crop_top, crop_left + width, crop_top + height)
        )

        return Image.alpha_composite(base_rgba, cropped_overlay)

    @staticmethod
    def _sanitize_storage_path(path: str, *, force_extension: str | None = None) -> str:
        """Limpia rutas relativas y opcionalmente fuerza una extensión (ej. .webp)."""
        cleaned = path.strip().lstrip("/").replace("\\", "/")
        if not cleaned or ".." in Path(cleaned).parts:
            raise StorageServiceError("Ruta de almacenamiento inválida.")
        if force_extension:
            p = Path(cleaned)
            ext = force_extension if force_extension.startswith(".") else f".{force_extension}"
            cleaned = (p.parent / f"{p.stem}{ext}").as_posix() if p.parent != Path(".") else f"{p.stem}{ext}"
        return cleaned

    def _upload_bytes(
        self,
        *,
        bucket: str,
        path: str,
        data: bytes,
        content_type: str,
        upsert: bool = True,
    ) -> None:
        """Sube bytes al bucket indicado de Supabase Storage."""
        file_options: dict[str, Any] = {
            "content-type": content_type,
            "upsert": "true" if upsert else "false",
        }
        try:
            self.client.storage.from_(bucket).upload(
                path=path,
                file=data,
                file_options=file_options,
            )
        except Exception as exc:
            raise StorageServiceError(
                f"Error al subir el archivo '{path}' al bucket '{bucket}': {exc}"
            ) from exc

    def create_signed_url(
        self,
        *,
        path: str,
        bucket: str = PRIVATE_BUCKET,
        expires_in: int = 3600,
    ) -> str:
        """Genera una URL firmada temporal para acceder a un archivo privado."""
        clean_path = self._sanitize_storage_path(path)
        try:
            result = self.client.storage.from_(bucket).create_signed_url(clean_path, expires_in)
        except Exception as exc:
            raise StorageServiceError(
                f"Error generando URL firmada para '{clean_path}': {exc}"
            ) from exc

        if isinstance(result, dict):
            signed = result.get("signedURL") or result.get("signedUrl") or result.get("signed_url")
            if signed:
                return str(signed)
        raise StorageServiceError(f"No se pudo obtener la URL firmada para '{clean_path}'.")

    def upload_public_image(
        self,
        *,
        file_bytes: bytes,
        destination_path: str,
        max_dimension: int = 1920,
        quality: int = 85,
    ) -> str:
        """Optimiza una imagen a formato WebP y la sube al bucket público."""
        image = self._open_image(file_bytes)
        resized = self._resize_proportional(image, max_dimension)
        webp_bytes = self._encode_webp(resized, quality=quality)

        webp_path = self._sanitize_storage_path(destination_path, force_extension=".webp")
        self._upload_bytes(
            bucket=self.PUBLIC_BUCKET,
            path=webp_path,
            data=webp_bytes,
            content_type="image/webp",
        )
        return self.client.storage.from_(self.PUBLIC_BUCKET).get_public_url(webp_path)

    def upload_session_proof(
        self,
        *,
        file_bytes: bytes,
        sesion_codigo: str,
        filename: str,
        expires_in: int = 3600,
        thumb_max_dimension: int = 600,
        preview_max_dimension: int = 1600,
    ) -> PruebaProcesada:
        """Genera miniatura WebP y vista previa con marca de agua, subiéndolas al bucket privado."""
        image = self._open_image(file_bytes)
        stem = Path(filename).stem or "foto"
        unique_id = uuid4().hex[:10]

        # 1. Miniatura WebP ligera
        thumb_img = self._resize_proportional(image, thumb_max_dimension)
        thumb_bytes = self._encode_webp(thumb_img, quality=75)
        thumb_path = self._sanitize_storage_path(
            f"{sesion_codigo}/pruebas/thumb_{stem}_{unique_id}.webp",
            force_extension=".webp",
        )
        self._upload_bytes(
            bucket=self.PRIVATE_BUCKET,
            path=thumb_path,
            data=thumb_bytes,
            content_type="image/webp",
        )

        # 2. Vista previa WebP con marca de agua diagonal semitransparente
        preview_base = self._resize_proportional(image, preview_max_dimension)
        watermarked_img = self._apply_diagonal_watermark(preview_base)
        watermarked_bytes = self._encode_webp(watermarked_img, quality=80)
        watermark_path = self._sanitize_storage_path(
            f"{sesion_codigo}/pruebas/wm_{stem}_{unique_id}.webp",
            force_extension=".webp",
        )
        self._upload_bytes(
            bucket=self.PRIVATE_BUCKET,
            path=watermark_path,
            data=watermarked_bytes,
            content_type="image/webp",
        )

        return PruebaProcesada(
            miniatura_path=thumb_path,
            marca_agua_path=watermark_path,
            url_miniatura=self.create_signed_url(
                path=thumb_path,
                bucket=self.PRIVATE_BUCKET,
                expires_in=expires_in,
            ),
            url_marca_agua=self.create_signed_url(
                path=watermark_path,
                bucket=self.PRIVATE_BUCKET,
                expires_in=expires_in,
            ),
        )

    def upload_edited_photo(
        self,
        *,
        file_bytes: bytes,
        sesion_codigo: str,
        filename: str,
        content_type: str | None = None,
        expires_in: int = 3600,
    ) -> ArchivoPrivadoSubido:
        """Sube una fotografía editada final sin marca de agua al bucket privado sesiones."""
        if not file_bytes:
            raise StorageServiceError("El archivo editado está vacío.")

        # Valida integridad de la imagen antes de almacenarla
        self._open_image(file_bytes)

        safe_name = Path(filename).name or f"{uuid4().hex}.jpg"
        detected_type = content_type or mimetypes.guess_type(safe_name)[0] or "image/jpeg"
        unique_name = f"{uuid4().hex[:10]}_{safe_name}"
        dest_path = self._sanitize_storage_path(f"{sesion_codigo}/editadas/{unique_name}")

        self._upload_bytes(
            bucket=self.PRIVATE_BUCKET,
            path=dest_path,
            data=file_bytes,
            content_type=detected_type,
        )
        signed_url = self.create_signed_url(
            path=dest_path,
            bucket=self.PRIVATE_BUCKET,
            expires_in=expires_in,
        )
        return ArchivoPrivadoSubido(path=dest_path, signed_url=signed_url)

    def delete_file(self, *, path: str, bucket: str) -> None:
        """Elimina un archivo de un bucket de Supabase Storage."""
        clean_path = self._sanitize_storage_path(path)
        try:
            self.client.storage.from_(bucket).remove([clean_path])
        except Exception as exc:
            raise StorageServiceError(
                f"Error al eliminar '{clean_path}' del bucket '{bucket}': {exc}"
            ) from exc
