"""ACMEI Raven credential handling. Secrets are never returned to the browser."""
import ctypes
import re
import sys
from ctypes import wintypes

STORE = r'Software\ACMEI\Workbench8872Raven\ProviderKeys'
PROVIDERS = ('openai', 'sarvam')
KEY_FORMAT = re.compile(r'[A-Za-z0-9_.+/=-]{12,512}', re.ASCII)

def decode_key(value):
    candidate = value.strip() if isinstance(value, str) else ''
    return candidate if KEY_FORMAT.fullmatch(candidate) else ''

def dpapi(data, encrypt):
    if sys.platform != 'win32':
        raise OSError('Windows storage unavailable')
    class Blob(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('data', ctypes.POINTER(ctypes.c_ubyte))]
    crypt = ctypes.WinDLL('crypt32', use_last_error=True)
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    buf = (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
    src = Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte)))
    dst = Blob()
    op = crypt.CryptProtectData if encrypt else crypt.CryptUnprotectData
    op.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p,
                   ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(Blob)]
    op.restype = wintypes.BOOL
    free = kernel.LocalFree
    free.argtypes = [ctypes.c_void_p]; free.restype = ctypes.c_void_p
    try:
        if not op(ctypes.byref(src), None, None, None, None, 1, ctypes.byref(dst)):
            raise OSError('Windows could not protect the credential')
        return ctypes.string_at(dst.data, dst.size)
    finally:
        ctypes.memset(buf, 0, len(data))
        if dst.data:
            ctypes.memset(dst.data, 0, dst.size)
            free(ctypes.cast(dst.data, ctypes.c_void_p))

def remember(provider, value):
    if provider not in PROVIDERS:
        raise ValueError('Unknown provider')
    import winreg
    encrypted = dpapi(value.encode('ascii'), True)
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, STORE, 0, winreg.KEY_SET_VALUE) as k:
        winreg.SetValueEx(k, provider, 0, winreg.REG_BINARY, encrypted)

def restore():
    if sys.platform != 'win32':
        return {}
    import winreg
    loaded = {}
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, STORE) as k:
            for provider in PROVIDERS:
                try:
                    data, kind = winreg.QueryValueEx(k, provider)
                    if kind == winreg.REG_BINARY and 1 <= len(data) <= 8192:
                        value = decode_key(dpapi(data, False).decode('ascii'))
                        if value:
                            loaded[provider] = value
                except (OSError, UnicodeError, ValueError):
                    pass
    except OSError:
        pass
    return loaded
