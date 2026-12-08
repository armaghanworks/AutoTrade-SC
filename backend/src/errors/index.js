'use strict';
// Custom error hierarchy (error handling + inheritance).
// Services throw these; middleware/errorHandler.js turns them into clear JSON messages.

class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
  }
}
class ValidationError extends AppError {
  constructor(message, field = null) { super(message, 400); this.field = field; }
}
class AuthError extends AppError {
  constructor(message = 'Please log in to continue.') { super(message, 401); }
}
class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do this.') { super(message, 403); }
}
class NotFoundError extends AppError {
  constructor(message = 'Record not found.') { super(message, 404); }
}
class ConflictError extends AppError {
  constructor(message) { super(message, 409); }
}
class DatabaseError extends AppError {
  constructor(message = 'Service temporarily unavailable, please try again.') { super(message, 503); }
}
// Thrown by GeminiClient. Never shown to the user: RecommendationService catches it and uses fallback scoring.
class AiServiceError extends AppError {
  constructor(message) { super(message, 502); }
}

// Thrown when someone keeps trying prices that are too low (stops guessing the seller's hidden lowest price).
class RateLimitError extends AppError {
  constructor(message = 'Too many attempts. Please try again later.') { super(message, 429); }
}

// Thrown by PlaceSearchClient when the place search (OpenStreetMap) cannot be reached or answers badly.
class PlaceServiceError extends AppError {
  constructor(message = 'Place search is unavailable right now. You can still choose a city from the list.') { super(message, 503); }
}

module.exports = { AppError, RateLimitError, PlaceServiceError, ValidationError, AuthError, ForbiddenError, NotFoundError, ConflictError, DatabaseError, AiServiceError };
