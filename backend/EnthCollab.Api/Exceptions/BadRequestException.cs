using EnthCollab.Api.Exceptions;

public class BadRequestException(string m) : AppException(m, StatusCodes.Status400BadRequest);
