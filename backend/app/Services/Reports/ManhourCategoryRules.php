<?php

namespace App\Services\Reports;

/**
 * Category and group rules for the man-hour report.
 *
 * fldDirect 0 is KDT Indirect. fldKHIIndirect is read only when fldDirect is 1:
 * 1 is KHI Indirect, and any other value is KHI Direct.
 * A project group on projectstable owns the hours. A project with no group
 * uses the group written on the daily report.
 */
class ManhourCategoryRules
{
    public const KHI_DIRECT = 'khi-direct';

    public const KHI_INDIRECT = 'khi-indirect';

    public const KDT_INDIRECT = 'kdt-indirect';

    /**
     * @return list<array{id: string, name: string, requestTypeId: string, sortOrder: int}>
     */
    public static function classifications(): array
    {
        return [
            ['id' => self::KHI_DIRECT, 'name' => 'KHI Direct', 'requestTypeId' => self::KHI_DIRECT, 'sortOrder' => 1],
            ['id' => self::KHI_INDIRECT, 'name' => 'KHI Indirect', 'requestTypeId' => self::KHI_INDIRECT, 'sortOrder' => 2],
            ['id' => self::KDT_INDIRECT, 'name' => 'KDT Indirect', 'requestTypeId' => self::KDT_INDIRECT, 'sortOrder' => 3],
        ];
    }

    public static function classificationId(int $direct, int $khiIndirect): ?string
    {
        if ($direct === 0) {
            return self::KDT_INDIRECT;
        }

        if ($direct !== 1) {
            return null;
        }

        return $khiIndirect === 1 ? self::KHI_INDIRECT : self::KHI_DIRECT;
    }

    public static function reportGroup(?string $projectGroup, ?string $dailyGroup): ?string
    {
        $project = trim((string) $projectGroup);
        if ($project !== '') {
            return $project;
        }

        $daily = trim((string) $dailyGroup);

        return $daily === '' ? null : $daily;
    }

    public static function hoursFromMinutes(float $minutes): float
    {
        return round($minutes / 60, 2);
    }
}
