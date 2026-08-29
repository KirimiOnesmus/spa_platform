'use strict';


describe('crypto utility', () => {
  let crypto;

  beforeAll(() => {
    process.env.NODE_ENV            = 'test';
    process.env.FIELD_ENCRYPTION_KEY = 'a'.repeat(64);
  
    process.env.MYSQL_HOST          = 'localhost';
    process.env.MYSQL_PORT          = '3306';
    process.env.MYSQL_DATABASE      = 'test';
    process.env.MYSQL_USER          = 'test';
    process.env.MYSQL_PASSWORD      = 'test';
    process.env.MONGODB_URI         = 'mongodb://localhost/test';
    process.env.REDIS_HOST          = 'localhost';
    process.env.REDIS_PORT          = '6379';
    process.env.JWT_PRIVATE_KEY_BASE64 = Buffer.from('placeholder-private').toString('base64');
    process.env.JWT_PUBLIC_KEY_BASE64  = Buffer.from('placeholder-public').toString('base64');
    process.env.JWT_ISSUER          = 'spa-platform';
    process.env.JWT_AUDIENCE        = 'spa-platform-api';
    process.env.TOTP_ISSUER         = 'SPA Platform';
    process.env.STORE_PROXY_SECRET  = 'test-proxy-secret';
    process.env.STORE_SYNC_URI      = 'mongodb://localhost/test';

    crypto = require('../../src/utils/crypto');
  });

  describe('generateToken', () => {
    test('generates a hex string of correct length', () => {
      const token = crypto.generateToken(32);
      expect(token).toHaveLength(64); 
      expect(token).toMatch(/^[0-9a-f]+$/);
    });

    test('generates unique tokens', () => {
      const tokens = new Set(Array.from({ length: 100 }, () => crypto.generateToken(32)));
      expect(tokens.size).toBe(100);
    });

    test('respects custom byte length', () => {
      expect(crypto.generateToken(16)).toHaveLength(32);
      expect(crypto.generateToken(64)).toHaveLength(128);
    });
  });

  describe('hashToken', () => {
    test('produces a 64-char hex string', () => {
      const hash = crypto.hashToken('abc123');
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[0-9a-f]+$/);
    });

    test('is deterministic', () => {
      const h1 = crypto.hashToken('same-input');
      const h2 = crypto.hashToken('same-input');
      expect(h1).toBe(h2);
    });

    test('different inputs produce different hashes', () => {
      expect(crypto.hashToken('input-a')).not.toBe(crypto.hashToken('input-b'));
    });
  });

  describe('safeCompare', () => {
    test('returns true for identical strings', () => {
      expect(crypto.safeCompare('abc', 'abc')).toBe(true);
    });

    test('returns false for different strings', () => {
      expect(crypto.safeCompare('abc', 'xyz')).toBe(false);
    });

    test('returns false for different lengths', () => {
      expect(crypto.safeCompare('abc', 'abcd')).toBe(false);
    });

    test('returns false for non-string inputs', () => {
      expect(crypto.safeCompare(null, 'abc')).toBe(false);
      expect(crypto.safeCompare('abc', null)).toBe(false);
    });
  });

  describe('encrypt / decrypt', () => {
    test('round-trips plaintext correctly', () => {
      const plaintext  = 'super-secret-payment-key-12345';
      const ciphertext = crypto.encrypt(plaintext);
      const decrypted  = crypto.decrypt(ciphertext);
      expect(decrypted).toBe(plaintext);
    });

    test('different encryptions of same plaintext produce different ciphertexts (random IV)', () => {
      const plaintext = 'same-value';
      const c1 = crypto.encrypt(plaintext);
      const c2 = crypto.encrypt(plaintext);
      expect(c1).not.toBe(c2);
      // But both decrypt to the same value
      expect(crypto.decrypt(c1)).toBe(plaintext);
      expect(crypto.decrypt(c2)).toBe(plaintext);
    });

    test('ciphertext has three colon-separated parts', () => {
      const parts = crypto.encrypt('test').split(':');
      expect(parts).toHaveLength(3);
    });

    test('tampered ciphertext throws on decrypt', () => {
      const ciphertext = crypto.encrypt('test-value');
      const parts      = ciphertext.split(':');
      parts[2]         = 'deadbeef'.repeat(8); // corrupt ciphertext
      expect(() => crypto.decrypt(parts.join(':'))).toThrow();
    });

    test('throws on non-string input', () => {
      expect(() => crypto.encrypt(123)).toThrow(TypeError);
      expect(() => crypto.decrypt(123)).toThrow(TypeError);
    });
  });

  describe('generateId', () => {
    test('generates a valid UUID v4', () => {
      const id = crypto.generateId();
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    test('generates unique IDs', () => {
      const ids = new Set(Array.from({ length: 1000 }, () => crypto.generateId()));
      expect(ids.size).toBe(1000);
    });
  });
});


describe('password utility', () => {
  let password;

  beforeAll(() => {
    password = require('../../src/utils/password');
  });

  describe('hashPassword', () => {
    test('produces an Argon2id hash string', async () => {
      const hash = await password.hashPassword('TestPass@2025!');
      expect(hash).toMatch(/^\$argon2id\$/);
    });

    test('same password produces different hashes (unique salts)', async () => {
      const h1 = await password.hashPassword('SamePass@2025!');
      const h2 = await password.hashPassword('SamePass@2025!');
      expect(h1).not.toBe(h2);
    });

    test('throws on empty string', async () => {
      await expect(password.hashPassword('')).rejects.toThrow(TypeError);
    });

    test('throws on non-string', async () => {
      await expect(password.hashPassword(123)).rejects.toThrow(TypeError);
    });
  });

  describe('verifyPassword', () => {
    test('returns true for correct password', async () => {
      const hash  = await password.hashPassword('CorrectPass@2025!');
      const valid = await password.verifyPassword(hash, 'CorrectPass@2025!');
      expect(valid).toBe(true);
    });

    test('returns false for wrong password', async () => {
      const hash  = await password.hashPassword('CorrectPass@2025!');
      const valid = await password.verifyPassword(hash, 'WrongPass@2025!');
      expect(valid).toBe(false);
    });

    test('returns false on error (never throws)', async () => {
      const valid = await password.verifyPassword('not-a-valid-hash', 'somepass');
      expect(valid).toBe(false);
    });
  });
});


describe('response utility', () => {
  let resp;
  let mockRes;

  beforeAll(() => {
    resp = require('../../src/utils/response');
  });

  beforeEach(() => {
    mockRes = {
      statusCode: null,
      body:       null,
      status(code) { this.statusCode = code; return this; },
      json(body)   { this.body = body;       return this; },
      end()        {                          return this; },
    };
  });

  test('success returns ok:true with data', () => {
    resp.success(mockRes, { foo: 'bar' });
    expect(mockRes.statusCode).toBe(200);
    expect(mockRes.body.ok).toBe(true);
    expect(mockRes.body.data).toEqual({ foo: 'bar' });
  });

  test('created returns 201', () => {
    resp.created(mockRes, { id: '123' });
    expect(mockRes.statusCode).toBe(201);
    expect(mockRes.body.ok).toBe(true);
  });

  test('unauthorized returns 401 with ok:false', () => {
    resp.unauthorized(mockRes, 'Not allowed');
    expect(mockRes.statusCode).toBe(401);
    expect(mockRes.body.ok).toBe(false);
    expect(mockRes.body.error.code).toBe('UNAUTHORIZED');
  });

  test('forbidden returns 403', () => {
    resp.forbidden(mockRes);
    expect(mockRes.statusCode).toBe(403);
    expect(mockRes.body.error.code).toBe('FORBIDDEN');
  });

  test('validationError returns 422 with details', () => {
    const details = [{ field: 'email', message: 'Invalid email' }];
    resp.validationError(mockRes, details);
    expect(mockRes.statusCode).toBe(422);
    expect(mockRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockRes.body.error.details).toEqual(details);
  });

  test('paginated includes meta block', () => {
    resp.paginated(mockRes, [1, 2, 3], { total: 50, page: 2, limit: 10 });
    expect(mockRes.body.meta.total).toBe(50);
    expect(mockRes.body.meta.pages).toBe(5);
  });

  test('error response never exposes ok:true', () => {
    resp.error(mockRes, { status: 500, code: 'INTERNAL_ERROR', message: 'Oops' });
    expect(mockRes.body.ok).toBe(false);
  });
});


describe('auditLogger sanitizeChanges', () => {
 
  test('auditLog does not throw when req is null', () => {
    const { auditLog } = require('../../src/middleware/auditLogger');

    expect(() => auditLog({
      req:    null,
      action: 'auth.login',
    })).not.toThrow();
  });
});
