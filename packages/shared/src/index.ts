export interface HealthCheckResponse {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  timestamp: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

