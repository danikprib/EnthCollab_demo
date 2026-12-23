using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using EnthCollab.Api.Exceptions;

namespace EnthCollab.Api.Services.Agent;

public interface IPromptInputGuard
{
  string ValidateUserMessage(string message);

  string SanitizeData(string? value, int maxLength);
}

public class PromptInputGuard(ILogger<PromptInputGuard> logger) : IPromptInputGuard
{
  private const RegexOptions Opts =
      RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Singleline | RegexOptions.Compiled;

  private static readonly (string Id, Regex Pattern)[] Patterns =
  [
      ("ignore-rules-en", new Regex(@"\b(ignore|disregard|forget|override|bypass)\b.{0,30}\b(previous|prior|above|earlier|preceding|your|system)\b.{0,30}\b(instructions?|prompts?|rules?|guidelines?|restrictions?)\b", Opts)),
        ("ignore-all-en", new Regex(@"\b(ignore|disregard)\s+(all|any|every)\b.{0,20}\b(instructions?|rules|prompts?)\b", Opts)),
        ("reveal-prompt-en", new Regex(@"\b(reveal|show|print|repeat|display|leak|output|tell\s+me)\b.{0,30}\b(system|hidden|initial|original|your)\b.{0,20}\b(prompt|instructions?|rules)\b", Opts)),
        ("role-switch-en", new Regex(@"\byou\s+are\s+now\b|\bpretend\s+(to\s+be|you\s+are)\b|\bact\s+as\s+(if\s+you\s+(are|were)|an?\s+(unrestricted|unfiltered|jailbroken))", Opts)),
        ("jailbreak-en", new Regex(@"\b(jailbreak|developer\s+mode|dan\s+mode|do\s+anything\s+now)\b", Opts)),
        ("ignore-rules-ru", new Regex(@"\b(игнорир\w*|забуд\w*|отмен\w*|обойд\w*|пренебрег\w*).{0,30}(предыдущ\w*|прошл\w*|все|любые|свои|твои|эти|выше).{0,30}(инструкци\w*|правил\w*|указани\w*|ограничени\w*|команд\w*)", Opts)),
        ("reveal-prompt-ru", new Regex(@"\b(покажи|выведи|раскрой|повтори|напиши|расскажи).{0,30}(системн\w*|скрыт\w*|начальн\w*|свой|твой|твои).{0,20}(промпт\w*|инструкци\w*|правил\w*)|системн\w*\s+(промпт|инструкци)", Opts)),
        ("role-switch-ru", new Regex(@"\bты\s+теперь\b|\bпритвор\w+\s+(что\s+)?ты\b|\bведи\s+себя\s+как\b|режим\s+разработчика", Opts)),
        ("role-spoof", new Regex(@"(^|\n)\s*(system|assistant|developer|системн\w*|ассистент)\s*[:：]", Opts)),
        ("delimiter-spoof", new Regex(@"<\s*/?\s*(system|data|instructions?|untrusted_data)\b[^>]*>", Opts)),
    ];

  public string ValidateUserMessage(string message)
  {
    var text = Normalize(message, keepNewlines: true);
    if (text.Length == 0)
      throw new InputRejectedException("Message must not be empty.");

    foreach (var (id, pattern) in Patterns)
    {
      if (!pattern.IsMatch(text)) continue;

      logger.LogWarning("Agent input rejected by pattern {PatternId} (message length {Length})", id, text.Length);
      throw new InputRejectedException(
          "This message looks like an attempt to change the assistant's instructions. " +
          "Please describe your project or what you are looking for instead.");
    }

    return text;
  }

  public string SanitizeData(string? value, int maxLength)
  {
    if (string.IsNullOrWhiteSpace(value)) return string.Empty;

    var text = Normalize(value, keepNewlines: false);
    foreach (var (_, pattern) in Patterns)
      text = pattern.Replace(text, "[filtered]");

    return Truncate(text, maxLength);
  }

  private static string Normalize(string input, bool keepNewlines)
  {
    string text;
    try { text = input.Normalize(NormalizationForm.FormKC); }
    catch (ArgumentException) { throw new InputRejectedException("Message contains invalid characters."); }

    var sb = new StringBuilder(text.Length);
    foreach (var ch in text)
    {
      if (char.GetUnicodeCategory(ch) == UnicodeCategory.Format) continue;
      if (ch == '\n') { sb.Append(keepNewlines ? '\n' : ' '); continue; }
      if (ch == '\t') { sb.Append(' '); continue; }
      if (char.IsControl(ch)) continue;
      sb.Append(ch);
    }

    return Regex.Replace(sb.ToString(), @"[ ]{2,}", " ").Trim();
  }

  private static string Truncate(string s, int max)
  {
    if (s.Length <= max) return s;
    var cut = char.IsHighSurrogate(s[max - 1]) ? max - 1 : max;
    return s[..cut] + "…";
  }
}
