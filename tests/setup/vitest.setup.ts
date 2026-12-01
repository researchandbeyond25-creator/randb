import '@testing-library/jest-dom/vitest';

process.env.SESSION_SECRET = 'test-only-session-secret-at-least-32-characters';
delete process.env.DATABASE_URL;
delete process.env.SMTP_HOST;
