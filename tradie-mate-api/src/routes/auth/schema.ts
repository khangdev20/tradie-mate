import { FastifySchema } from 'fastify'

const mobileSessionFields = {
  access_token: { type: 'string' },
  expires_in: { type: 'number' },
  tradie_id: { type: ['string', 'null'] },
  is_new_user: { type: 'boolean' },
  first_name: { type: ['string', 'null'] },
  onboarding_status: { type: 'string' },
}

const legacySessionResponse = {
  type: 'object',
  properties: { ...mobileSessionFields, refresh_token: { type: 'string' } },
}

export const sendOtpSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['phone'],
    properties: {
      phone: { type: 'string', maxLength: 32 }
    }
  },
  response: {
    200: {
      type: 'object',
      properties: {
        message: { type: 'string' },
        expires_in: { type: 'number' }
      }
    }
  }
}

export const verifyOtpSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['phone', 'otp'],
    properties: {
      phone: { type: 'string', maxLength: 32 },
      otp: { type: 'string', pattern: '^[0-9]{6}$' }
    }
  },
  response: {
    200: legacySessionResponse
  }
}

export const refreshSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['refresh_token'],
    properties: {
      refresh_token: { type: 'string' }
    }
  },
  response: {
    200: {
      type: 'object',
      properties: {
        access_token: { type: 'string' },
        expires_in: { type: 'number' }
      }
    }
  }
}

export const logoutSchema: FastifySchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        message: { type: 'string' }
      }
    }
  }
}

export const emailRegisterSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 8 },
      name: { type: 'string' },
      first_name: { type: 'string' },
      last_name: { type: 'string' },
      phone: { type: 'string', maxLength: 32 },
      trade_type: { type: 'string' },
    }
  },
  response: {
    201: legacySessionResponse
  }
}

export const emailLoginSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string' },
    }
  },
  response: {
    200: legacySessionResponse
  }
}

export const forgotPasswordSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['email'],
    properties: {
      email: { type: 'string', format: 'email' }
    }
  },
  response: {
    200: {
      type: 'object',
      properties: {
        message: { type: 'string' }
      }
    }
  }
}

export const resetPasswordSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['token', 'password'],
    properties: {
      token: { type: 'string', minLength: 1 },
      password: { type: 'string', minLength: 8 },
    }
  },
  response: {
    200: {
      type: 'object',
      properties: {
        message: { type: 'string' }
      }
    }
  }
}

export const oauthCallbackSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['provider', 'id_token'],
    properties: {
      provider: { type: 'string', enum: ['google', 'apple'] },
      id_token: { type: 'string' },
      access_token: { type: 'string' },
      full_name: { type: 'string' },
      email: { type: 'string', format: 'email' },
    }
  },
  response: {
    200: legacySessionResponse
  }
}

export const socialSchema: FastifySchema = {
  body: {
    type: 'object',
    required: ['provider', 'idToken'],
    properties: {
      provider: { type: 'string', enum: ['google', 'apple'] },
      idToken: { type: 'string', minLength: 1 },
    },
  },
  response: { 200: { type: 'object', properties: mobileSessionFields } },
}

export const getAuthMethodsSchema: FastifySchema = {
  response: {
    200: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          provider: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          isPrimary: { type: 'boolean' },
          lastUsedAt: { type: 'string', format: 'date-time' }
        }
      }
    }
  }
}
