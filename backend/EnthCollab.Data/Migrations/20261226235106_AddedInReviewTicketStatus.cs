using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnthCollab.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddedInReviewTicketStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Ticket_Status",
                table: "Tickets");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Ticket_Status",
                table: "Tickets",
                sql: "\"Status\" IN ('Open','Taken','InReview','Done')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Ticket_Status",
                table: "Tickets");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Ticket_Status",
                table: "Tickets",
                sql: "\"Status\" IN ('Open','Taken','Done')");
        }
    }
}
