using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnthCollab.Data.Migrations
{
    /// <inheritdoc />
    public partial class CascadeFixForUserDeletion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TicketApplications_Users_ApplicantUserId",
                table: "TicketApplications");

            migrationBuilder.AddForeignKey(
                name: "FK_TicketApplications_Users_ApplicantUserId",
                table: "TicketApplications",
                column: "ApplicantUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TicketApplications_Users_ApplicantUserId",
                table: "TicketApplications");

            migrationBuilder.AddForeignKey(
                name: "FK_TicketApplications_Users_ApplicantUserId",
                table: "TicketApplications",
                column: "ApplicantUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
