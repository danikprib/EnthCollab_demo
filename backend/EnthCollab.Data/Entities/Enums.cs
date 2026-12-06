namespace EnthCollab.Data.Entities;
public enum ProjectStatus
{
    WIP,
    Finished,
    Cancelled,
    Frozen
}

public enum ProjectVisibility
{
    Public,
    Private
}

public enum TicketStatus
{
    Open,
    Taken,
    Done
}

public enum TicketDifficulty
{
    Easy,
    Medium,
    Hard,
    Advanced
}

public enum ApplicationStatus
{
    Pending,
    Accepted,
    Rejected
}
