"""Real-image Pilot V4 inference. No dataset/annotation readers or training calls."""
import hashlib
import io
import json
import pickle
import threading
from dataclasses import dataclass, field
from pathlib import Path
from time import perf_counter

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
import torch

from colab.pilot_segmentation import CHANNELS, PilotUNet, predict_page, sha256

ROOT = Path(__file__).resolve().parents[1]
ARCHITECTURE = 'pilot_unet_gn24_v1'
UNSUPPORTED = ('paper_line', 'margin', 'printed_text')
LABELS = dict(handwriting='Chữ viết tay', correction='Vùng sửa chữ', whiteout='Bút / băng xóa',
              correction_pen='Gạch xóa bằng bút', writer_dirt='Vết bẩn do người viết',
              paper_line='Đường kẻ giấy', margin='Đường lề', printed_text='Chữ in sẵn')
COLORS = dict(handwriting=(28, 167, 96), correction=(239, 151, 37), whiteout=(0, 172, 207),
              correction_pen=(220, 49, 86), writer_dirt=(155, 88, 210))


def default_checkpoint():
    candidates = [ROOT/'runs/segmentation_pilot_v4_run01/best_model.pt',
                  ROOT/'model/segmentation_pilot_v4_run01/best_model.pt']
    return next((p for p in candidates if p.is_file()), candidates[-1])


def pipeline_signature():
    names = [ROOT/'colab/pilot_segmentation.py', Path(__file__), ROOT/'src/pilot_features.py']
    return hashlib.sha256(b''.join(p.read_bytes() for p in names)).hexdigest()


@dataclass
class PilotResource:
    model: object
    device: object
    info: dict
    lock: object = field(default_factory=threading.Lock)


def load_model(path, device='cpu'):
    path = Path(path).resolve()
    if device not in ('cpu', 'cuda') or (device == 'cuda' and not torch.cuda.is_available()):
        raise ValueError('Thiết bị inference không khả dụng.')
    try:
        state = torch.load(path, map_location='cpu', weights_only=True)
    except (pickle.UnpicklingError,EOFError,RuntimeError) as error:
        raise ValueError('Không đọc được checkpoint Pilot V4 bằng chế độ weights_only an toàn.') from error
    if not isinstance(state, dict) or not {'model', 'config', 'epoch', 'validation'} <= state.keys():
        raise ValueError('Cần checkpoint best_model.pt của Pilot V4, không phải YOLO hoặc last.pt.')
    config = state['config']
    if not isinstance(config,dict) or not isinstance(state['validation'],dict):
        raise ValueError('Checkpoint thiếu config/validation dạng mapping.')
    if config.get('architecture') != ARCHITECTURE or tuple(config.get('channels', ())) != CHANNELS:
        raise ValueError('Sai kiến trúc hoặc thứ tự lớp; checkpoint phải là Pilot V4 5 kênh.')
    patch = config.get('patch_size')
    if not isinstance(patch, int) or patch < 128 or patch % 16:
        raise ValueError('patch_size của checkpoint không hợp lệ.')
    threshold = state['validation'].get('threshold')
    if not isinstance(threshold, (int, float)) or not 0 < threshold < 1:
        raise ValueError('Checkpoint thiếu threshold validation hợp lệ.')
    model = PilotUNet(base=24, classes=len(CHANNELS))
    model.load_state_dict(state['model'], strict=True)
    if not all(torch.isfinite(p).all().item() for p in model.parameters()):
        raise ValueError('Checkpoint chứa trọng số không hữu hạn.')
    model = model.to(torch.device(device)).eval()
    model.requires_grad_(False)
    info = dict(checkpoint=str(path), checkpoint_sha256=sha256(path), architecture=ARCHITECTURE,
                channels=list(CHANNELS), unsupported_channels=list(UNSUPPORTED),
                epoch=int(state['epoch'])+1, best_validation_macro_dice=state['validation'].get('macro_dice'),
                validation_channels=state['validation'].get('channels',{}),
                validation_threshold=float(threshold), patch_size=patch, tile_stride=patch*3//4,
                input='RGB uint8 -> float32 NCHW; x/127.5 - 1',
                padding='white RGB 255; bottom/right padding only; remove padding before merge',
                merge='mean of sigmoid probabilities in overlapping tiles; threshold after merge',
                device=device, runtime=dict(torch=str(torch.__version__), numpy=np.__version__,
                                           opencv=cv2.__version__),
                training_versions=config.get('versions', {}),
                background_targets_enabled=config.get('background_targets_enabled', False))
    return PilotResource(model, torch.device(device), info)


def decode_upload(data, max_bytes=25*1024*1024, max_pixels=20_000_000):
    if len(data) > max_bytes: raise ValueError('Ảnh vượt giới hạn 25 MB.')
    try:
        with Image.open(io.BytesIO(data)) as source:
            if source.format not in ('JPEG', 'PNG'):
                raise ValueError('Chỉ nhận JPG, JPEG hoặc PNG.')
            if source.width*source.height > max_pixels:
                raise ValueError('Ảnh vượt 20 triệu pixel. Hãy lưu một bản nhỏ hơn trước khi tải lên.')
            original_size = list(source.size)
            oriented = ImageOps.exif_transpose(source)
            if 'A' in oriented.getbands() or 'transparency' in oriented.info:
                rgba = oriented.convert('RGBA'); base = Image.new('RGBA', rgba.size, (255, 255, 255, 255))
                oriented = Image.alpha_composite(base, rgba).convert('RGB')
            else: oriented = oriented.convert('RGB')
            if min(oriented.size) < 16: raise ValueError('Ảnh cần ít nhất 16 × 16 pixel.')
            return np.array(oriented), dict(encoded_size=original_size, oriented_size=list(oriented.size),
                                           exif_orientation_applied=True, transparency_background='white')
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError('Không đọc được ảnh JPG/PNG hợp lệ.') from error


def working_image(rgb, max_edge=None):
    h, w = rgb.shape[:2]
    scale = 1. if not max_edge else min(1., max_edge/max(h, w))
    nw, nh = max(1, round(w*scale)), max(1, round(h*scale))
    image = rgb if (nw, nh) == (w, h) else cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA)
    return image, dict(oriented_size=[w, h], working_size=[nw, nh],
                       image_to_working=[[nw/w, 0, 0], [0, nh/h, 0], [0, 0, 1]],
                       working_to_image=[[w/nw, 0, 0], [0, h/nh, 0], [0, 0, 1]],
                       resized=(nw, nh) != (w, h), dewarp=False, clahe=False)


def inference_key(data, resource, max_edge, batch):
    settings = dict(model=resource.info['checkpoint_sha256'], device=str(resource.device),
                    max_edge=max_edge, batch=batch, pipeline=pipeline_signature())
    return hashlib.sha256(data+json.dumps(settings, sort_keys=True).encode()).hexdigest()


def infer(resource, rgb, batch=1, progress=None):
    if rgb.dtype != np.uint8 or rgb.ndim != 3 or rgb.shape[2] != 3:
        raise ValueError('Inference cần ảnh RGB uint8.')
    if batch < 1 or batch > 8: raise ValueError('Batch inference phải từ 1 đến 8.')
    started = perf_counter()
    with resource.lock:
        probabilities = predict_page(resource.model, rgb, resource.device,
                                     patch=resource.info['patch_size'], batch=batch, progress=progress)
    if probabilities.shape != (len(CHANNELS), *rgb.shape[:2]) or not np.isfinite(probabilities).all():
        raise ValueError('Model trả về mask sai kích thước hoặc không hữu hạn.')
    return probabilities, round(perf_counter()-started, 3)


def threshold_masks(probabilities, thresholds):
    if set(thresholds) != set(CHANNELS) or any(not np.isfinite(t) or not 0 < t < 1 for t in thresholds.values()):
        raise ValueError('Cần threshold trong (0,1) cho đúng 5 kênh.')
    return {name: (probabilities[i] >= thresholds[name]).astype(np.uint8)*255 for i, name in enumerate(CHANNELS)}


def overlay(rgb, masks, enabled, opacity=.45):
    if not 0 <= opacity <= 1: raise ValueError('Opacity phải trong [0,1].')
    colors = np.zeros_like(rgb, dtype=np.float32); count = np.zeros(rgb.shape[:2], np.float32)
    for name in enabled:
        if name not in COLORS: continue
        active = masks[name] > 0
        colors[active] += COLORS[name]; count[active] += 1
    colors /= np.maximum(1, count)[..., None]
    amount = (count > 0)[..., None]*opacity
    return np.rint(rgb*(1-amount)+colors*amount).clip(0, 255).astype(np.uint8)


def encode_png(array):
    buffer = io.BytesIO(); Image.fromarray(array).save(buffer, 'PNG', compress_level=6)
    return buffer.getvalue()
