# Asterion design review

**The battle should change the next decision on the map.** A useful test is whether a player can name the ship they pulled out of danger, explain what the maneuver cost, and point to the port that can repair it. That connects a captain's story to the next turn's budget.

In the [new tactical simulation](tactical-checks.md), withdrawing a scout at half hull raised its survival count from 17 to 25 across 32 dispersed fights, at a cost of one fewer win overall. In concentrated fights the same policy cost nine wins. On automatic control, revised behavior helped scouts survive 31 of 64 engagements, up from zero in the first test.

## Where the original breaks that connection

In *Asterion Reach* 0.23.0, a commander can appoint the first defender, split a fleet and inspect damage rolls. Once the opponent arrives, the player watches the consequences through a report. A surprisingly important choice has already happened in the fleet list.

I tested four full-strength Concord frigates against four Veyr frigates across 100 paired seeds. The original engine's forecast was **48 against 48, Contested** in all 300 trials. Here is who still had frigates in orbit after one attack.

| Defender grouping | Attackers only | Both sides | Defenders only | Mean surviving attackers |
| --- | ---: | ---: | ---: | ---: |
| One group of four | 3 | 91 | 6 | 0.94 |
| Two pairs | 100 | 0 | 0 | 2.11 |
| Four single ships | 100 | 0 | 0 | 3.00 |

The forecast sums opposing firepower. The battle routine takes on one group at a time for up to four exchanges each. Every other defender waits its turn. Even if this rewards concentration by design, the forecast misses the decisive difference. Give all eligible local defenders the same clock. If ships arrive late, show their arrival time. A player should be able to see why they lost the advantage.

These are controlled encounters. They say little about campaign win rates. The [probe](grouping.mjs) creates a wartime fixture, uses the original split and attack commands, checks the starting random state and validates the saves. Run `node work/critique/grouping.mjs` with the sibling `../awesome_4x` at `705712a` to reproduce the [counts](grouping.json). The relevant functions are `estimateCombat`, `command` and `battle` in its `src/game.js`.

## First priority · Make command worth learning

**Give ships different jobs.** Both original military hulls move one jump and deliver nearly identical base attack per construction work, 12/26 and 31/65. Cruisers still save fleet slots and upkeep. Their appeal mostly lies in concentration. [Eladrin's account of Stellaris combat](https://steamcommunity.com/games/281990/announcements/detail/6367552285390838901) describes long-range opening volleys crowding out other roles. Test a small fast ship taking a distant objective while the larger hull holds an approach. Replay with a concentrated fleet. If the same lineup and orders excel at both open fights and dispersed objectives, revisit travel time, cover and scoring before adding hull classes.

**Make delegation trustworthy.** [Bart Stewart](https://www.gamedeveloper.com/design/five-suggestions-for-4x-fun) argues that frequent tactical demands can crowd out long-term planning. [Total War players](https://www.reddit.com/r/totalwarhammer/comments/1py6x5r/newbie_here_auto_resolve_is_discouraging/) describe both the relief of skipping routine fights and the discouragement of being unable to match a generous automatic result. These are individual experiences. Use one battle simulation for delegation and live command. Offer skirmishes for practice. On identical inputs, compare a delegated result against an unattended battle under the same AI orders, ship by ship. Compare losses, withdrawal, hull and rewards as well as victory.

**Make the next order predictable.** [Fraser Brown's Homeworld 3 review](https://www.pcgamer.com/games/rts/homeworld-3-review/) praises delegating target choice and describes chasing down unexpected group movement. [Kirk Hamilton's FTL tablet review](https://kotaku.com/the-best-starship-simulator-around-is-even-better-on-i-1557750017) credits pause with making precise orders comfortable. Phones have less room. Follow [W3C's guidance on alternatives to dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) with a roster and tap destinations. On desktop and a narrow phone, pause, move everyone, redirect one overlapping ship, then inspect the others. The affected ships and destinations should be visible before time resumes. Repeat after that ship is lost to catch accidental selection of the entire fleet.

## Second priority · Protect the campaign

**Spend attention deliberately.** [Soren Johnson's design notes on orders](https://www.designer-notes.com/old-world-designer-notes-1-orders/) describe choosing between mobilization and development. In the original, each new colony adds income, points and another order until the cap. The [campaign replay](../campaign/README.md) spent 88 of 231 orders and saw no fleet combat in 26 completed turns. One peaceful run is useful evidence that a player can miss the new feature. Give the first expedition two viable destinations and an optional nearby fight with a visible reward. Preserve an economical way around it. Test whether either opening leaves a reason to defer a project, and whether both can reach a first character choice without declaring war.

**Let the world remember.** [Brown](https://www.pcgamer.com/old-world-review/) found *Old World*'s characters compelling. [Josho Brouwers](https://www.ancientworldmagazine.com/reviews/old-world-2021/) found their consequences buried under notifications and disconnected from his plans. [Justin Ma and Matthew Davis](https://media.gdcvault.com/GD_Mag_Archives/GDM_April_2013.pdf#page=38) describe persistent event repetition even after nearly doubling *FTL*'s event text. The original Patient Reef offers a way to make one story last. Preserving it ties a discovery to a colony, infrastructure and three cycles of protection. Give a named officer a choice that changes the next voyage or repair, carry the result across a save, and let the player see where they earned it.

**Keep a rival's finish within reach.** [Ed Beach describes](https://www.pcgamesn.com/civilization-vi/strategy-game-endgame-design) how alternative victories let an empire pivot. [Johnson warns](https://www.designer-notes.com/old-world-designer-notes-11-the-end/) that too much specialization locks in a plan early. The original's beacon race works because the sites are public to contacts and a blockade can interrupt progress. Retain that kind of interaction. When the warning appears, count the turns needed to reach a vulnerable site, including any diplomatic delay. If the earliest response arrives after victory, move the warning earlier. Check for a winner even when an AI finishes during turn resolution.

## How to tell whether the story worked

After play, hide the log and ask someone to describe one choice that changed a later turn. Then compare their account with the actual record. [Max Kreminski and colleagues](https://cdn.aaai.org/ojs/5223/5223-52-8321-1-10-20190920.pdf) explain how players' retellings reveal what they make of a simulation. If someone remembers a rescue but misunderstands why the ship survived, check the feedback. If they recall a promotion yet never changed an order, revisit the benefit. These are proposed playtest questions. The numerical experiments measure combat behavior only.
