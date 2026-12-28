<?php

namespace App\Enums\Games;

enum GameSlug: string
{
    /**
     * Tower 2 keeps one tower per account for now. Later tower files will each
     * get their own save slot, so the slot names the file rather than "autosave".
     */
    public const TOWER_2_SLOT = 'main';

    case ChicksChallenge = 'chicks-challenge';
    case BlockBlaster = 'block-blaster';
    case PlateEscape = 'plate-escape';
    case MarbleSort = 'marble-sort';
    case ParkingPickup = 'parking-pickup';
    case Hover = 'hover';
    case MathHorde = 'math-horde';
    case TwentyFortyEight = '2048';
    case MarbleWorks = 'marble-works';
    case Tower2 = 'tower-2';
    case TowerDefense = 'tower-defense';
    case Klondike = 'klondike';
    /** The unit lessons, one level row for each unit. The course keeps its own progress in `mandarin_practice_events`. */
    case Mandarin = 'mandarin';
    /** Not a game: the flash cards shown between levels, the player's settings for them, and their points. */
    case Learning = 'learning';

    public function supports(GameDataScope $scope, string $slot): bool
    {
        return match ($scope) {
            GameDataScope::Profile => $this->supportsProfileSlot($slot),
            GameDataScope::Level => $this->supportsLevelSlot($slot),
            GameDataScope::Save => $this === self::Tower2
                ? $slot === self::TOWER_2_SLOT
                : in_array($this, [self::MarbleSort, self::ParkingPickup, self::TwentyFortyEight, self::TowerDefense, self::Klondike], true) && $slot === 'autosave',
        };
    }

    private function supportsProfileSlot(string $slot): bool
    {
        // The cards are spread over rows, so that a long word list fits the size limit of each.
        if ($this === self::Learning) {
            return $slot === 'inventory' || preg_match('/^cards-[1-8]$/D', $slot) === 1;
        }

        if ($slot === 'default') {
            return true;
        }

        return $slot === 'inventory'
            && in_array($this, [self::MarbleSort, self::ParkingPickup], true);
    }

    private function supportsLevelSlot(string $slot): bool
    {
        // Tower 2 is a sandbox and Learning is not a game: no level campaign.
        if (in_array($this, [self::Tower2, self::Learning], true)) {
            return false;
        }

        // 2048 and Klondike keep only scores and stats: neither has a level campaign.
        if (in_array($this, [self::TwentyFortyEight, self::Klondike], true)) {
            return false;
        }

        if ($this === self::Hover) {
            return in_array($slot, ['city', 'neon', 'garden', 'temple', 'glacier', 'sewer', 'castle'], true);
        }

        if (! ctype_digit($slot) || (string) ((int) $slot) !== $slot) {
            return false;
        }

        $level = (int) $slot;
        $maximum = match ($this) {
            self::ChicksChallenge => 45,
            self::ParkingPickup => 40,
            self::PlateEscape => 30,
            self::MathHorde => 12,
            self::MarbleWorks => 24,
            self::TowerDefense, self::BlockBlaster => 30,
            default => 25,
        };

        return $level >= 1 && $level <= $maximum;
    }
}
