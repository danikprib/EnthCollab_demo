using System.Text.RegularExpressions;

namespace EnthCollab.Api.Services.Agent;

public static class AgentIntentRouter
{
  private const RegexOptions Opts =
      RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Singleline | RegexOptions.Compiled;

  private static readonly Regex Collaborators = new(
      @"\b(find|search|looking\s+for|look\s+for|recommend|suggest|show|match)\b.{0,40}\b(collaborators?|teammates?|members?|users?|people|developers?|engineers?|contributors?|partners?)\b" +
      @"|\bwho\s+(can|could|should|knows)\b" +
      @"|\b(найд\w*|найти|ищу|искать|подбер\w*|порекоменд\w*|покаж\w*|нужн\w*).{0,40}(коллег\w*|участник\w*|напарник\w*|люд\w+|разработчик\w*|инженер\w*|пользовател\w*)" +
      @"|\bкто\s+(может|сможет|мог\w*)\b", Opts);

  private static readonly Regex DraftWords = new(
      @"\b(idea|plan|draft|tickets?|hazards?|risks?|estimate|duration|break\s+down|roadmap)\b" +
      @"|\b(иде\w+|план\w*|тикет\w*|задач\w*|риск\w*|опасност\w*|оцен\w+|срок\w*|длительност\w*)", Opts);

  private static readonly Regex ProjectSearch = new(
      @"\b(open|wip|available|existing|matching)\b.{0,40}\bprojects\b" +
      @"|\bprojects\b.{0,60}\b(match\w*|join|contribute)\b" +
      @"|\b(join|contribute\s+to)\b.{0,20}\bproject\b" +
      @"|\b(найд\w*|найти|подбер\w*|порекоменд\w*|покаж\w*|ищу|искать).{0,40}проект" +
      @"|\b(присоедин\w+|поучаств\w+).{0,30}проект" +
      @"|\bоткрыт\w+\s+проект", Opts);

  public static AgentIntent Detect(string message)
  {
    if (Collaborators.IsMatch(message)) return AgentIntent.FindCollaborators;
    if (DraftWords.IsMatch(message)) return AgentIntent.DraftProject;
    if (ProjectSearch.IsMatch(message)) return AgentIntent.FindProjects;
    return AgentIntent.DraftProject;
  }
}
