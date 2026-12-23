namespace EnthCollab.Api.Exceptions;

public class InputRejectedException(string message)
    : AppException(message, StatusCodes.Status400BadRequest);

public class AiRateLimitedException()
    : AppException("The AI service is busy right now. Please wait a minute and try again.", StatusCodes.Status429TooManyRequests);

public class AiTimeoutException()
    : AppException("The AI service took too long to answer. Please try again.", StatusCodes.Status504GatewayTimeout);

public class AiUnavailableException(string message)
    : AppException(message, StatusCodes.Status502BadGateway);
