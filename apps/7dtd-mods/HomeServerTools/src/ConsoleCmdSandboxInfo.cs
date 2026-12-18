using System;
using System.Collections.Generic;
using SandboxOptions;

namespace HomeServerTools
{
    /// <summary>
    /// Gibt jede Sandbox-Option mit Enum-Index, aktuellem Wertindex und der Werteliste aus.
    /// Der Enum-Index und der Wertindex bilden den SandboxCode (je zwei Buchstaben Option,
    /// ein Buchstabe Wert, Basis 26 mit A = 0).
    /// </summary>
    public class ConsoleCmdSandboxInfo : ConsoleCmdAbstract
    {
        public override string[] getCommands() { return new[] { "sandboxinfo" }; }

        public override string getDescription() { return "Listet alle Sandbox-Optionen mit Index und Werteliste"; }

        public override void Execute(List<string> _params, CommandSenderInfo _senderInfo)
        {
            var console = SingletonMonoBehaviour<SdtdConsole>.Instance;
            foreach (SandboxOptions.SandboxOptions opt in Enum.GetValues(typeof(SandboxOptions.SandboxOptions)))
            {
                try
                {
                    var o = SandboxOptionManager.GetOption(opt);
                    if (o == null) continue;
                    var set = o.GetValueSet();
                    console.Output(string.Format("SBX|{0}|{1}|{2}|{3}|{4}",
                        (int)opt, opt, SandboxOptionManager.GetIndex(opt), o.ValueText,
                        set != null ? set.GetValueListString() : ""));
                }
                catch (Exception e)
                {
                    console.Output(string.Format("SBX|{0}|{1}|ERR|{2}", (int)opt, opt, e.Message));
                }
            }
        }
    }
}
