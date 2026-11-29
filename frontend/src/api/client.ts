import type {
  ApiErrorPayload,
  AuthTokenResponse,
  DashboardResponse,
  FillerDictionaryResponse,
  NormalizedValidationError,
  PresentationCreatePayload,
  PresentationItem,
  SlotSpinResponse,
  TranslateFn,
  UserProfile,
  ValidationErrorDetail,
} from '../types/domain';

const BASE_URL = import.meta.env.VITE_API_URL || '';

export interface ApiError extends Error {
  status: number;
  data: ApiErrorPayload | null;
  validationErrors: NormalizedValidationError[];
}

interface ApiErrorLike {
  status?: number;
  data?: ApiErrorPayload | null;
  validationErrors?: NormalizedValidationError[];
  message?: string;
  name?: string;
}

function extractValidationErrors(detailArray: ValidationErrorDetail[]): NormalizedValidationError[] {
  return detailArray.map((err) => {
    const field = Array.isArray(err?.loc)
      ? err.loc.filter((p) => p !== 'body').join('.')
      : '';
    return {
      field,
      type: err?.type || '',
      msg: err?.msg || JSON.stringify(err),
      ctx: err?.ctx || {},
    };
  });
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('pt_token');
  const normalizedPath = path.startsWith('/api')
    ? path
    : `/api${path.startsWith('/') ? path : `/${path}`}`;

  const extraHeaders =
    options.headers && !(options.headers instanceof Headers) && !Array.isArray(options.headers)
      ? options.headers
      : {};

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${normalizedPath}`, {
    ...options,
    headers,
  });

  let data: ApiErrorPayload | null = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as ApiErrorPayload;
    } catch {
      data = null;
    }
  } else {
    const text = await response.text();
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    let validationErrors: NormalizedValidationError[] = [];

    if (data) {
      if (typeof data.detail === 'string') {
        errorMessage = data.detail;
      } else if (Array.isArray(data.detail)) {
        validationErrors = extractValidationErrors(data.detail);
        errorMessage = validationErrors
          .map((item) => (item.field ? `${item.field}: ${item.msg}` : item.msg))
          .join('; ');
      } else if (data.message) {
        errorMessage = data.message;
      }
    }

    const error = new Error(errorMessage) as ApiError;
    error.status = response.status;
    error.data = data;
    error.validationErrors = validationErrors;
    throw error;
  }

  return data as T;
}

export function formatApiError(err: unknown, t: TranslateFn): string {
  if (!err) return t('auth.authFailed');

  const apiErr = err as ApiErrorLike;
  const detail = apiErr?.data?.detail;
  const validationErrors =
    Array.isArray(apiErr?.validationErrors) && apiErr.validationErrors.length > 0
      ? apiErr.validationErrors
      : Array.isArray(detail)
      ? extractValidationErrors(detail)
      : [];

  if (apiErr.status === 422 && validationErrors.length > 0) {
    const messages = validationErrors.map((item) => {
      if (item.field === 'email' || item.msg.toLowerCase().includes('email')) {
        return t('auth.errors.invalidEmail');
      }
      if (item.field === 'password') {
        if (item.type === 'string_too_short' || item.msg.toLowerCase().includes('at least')) {
          return t('auth.errors.passwordTooShort');
        }
        return t('auth.errors.passwordRequired');
      }
      return item.field ? `${item.field}: ${item.msg}` : item.msg;
    });
    return messages.join(' ');
  }

  const rawDetail = typeof detail === 'string' ? detail : apiErr.message || '';
  const lower = rawDetail.toLowerCase();

  if (lower.includes('email already registered')) {
    return t('auth.errors.emailAlreadyRegistered');
  }
  if (lower.includes('invalid email or password')) {
    return t('auth.errors.invalidCredentials');
  }
  if (lower.includes('inactive user')) {
    return t('auth.errors.inactiveUser');
  }
  if (lower.includes('no spins remaining')) {
    return t('slots.noSpinsLeft');
  }
  if (apiErr.status === 401 || lower.includes('validate credentials') || lower.includes('not authenticated')) {
    return t('auth.errors.unauthorized');
  }
  if (apiErr.status === 422) {
    return t('auth.errors.validationGeneric');
  }
  if (apiErr.name === 'TypeError' && lower.includes('fetch')) {
    return t('auth.errors.networkError');
  }

  return rawDetail || t('auth.authFailed');
}

export const authApi = {
  register({ email, password }: { email: string; password: string }): Promise<AuthTokenResponse> {
    return apiFetch<AuthTokenResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  login({ email, password }: { email: string; password: string }): Promise<AuthTokenResponse> {
    return apiFetch<AuthTokenResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  me(): Promise<UserProfile> {
    return apiFetch<UserProfile>('/api/auth/me', {
      method: 'GET',
    });
  },
};

export const slotsApi = {
  spin(): Promise<SlotSpinResponse> {
    return apiFetch<SlotSpinResponse>('/api/slots/spin', {
      method: 'POST',
    });
  },
};

export const presentationsApi = {
  create(payload: PresentationCreatePayload): Promise<PresentationItem> {
    return apiFetch<PresentationItem>('/api/presentations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  list(): Promise<DashboardResponse> {
    return apiFetch<DashboardResponse>('/api/presentations', {
      method: 'GET',
    });
  },
};

export function getFillerDictionary(): Promise<FillerDictionaryResponse | string[]> {
  return apiFetch<FillerDictionaryResponse | string[]>('/api/v1/filler-dictionary', {
    method: 'GET',
  });
}

export function updateFillerDictionary(words: string[]): Promise<FillerDictionaryResponse> {
  return apiFetch<FillerDictionaryResponse>('/api/v1/filler-dictionary', {
    method: 'PUT',
    body: JSON.stringify({ words }),
  });
}
