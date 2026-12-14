<?php

namespace App\Services\Reports;

use App\Services\Auth\KdtUser;
use Illuminate\Support\Facades\DB;

/**
 * Manhour Category Report permissions in kdtphdb.user_permissions.
 *
 * Access opens the report. All Group Access shows every group.
 * Without it, the report keeps only groups assigned in kdtphdb_new.employee_group.
 */
class ManhourReportAccess
{
    public const ACCESS_PERMISSION_ID = 61;

    public const ALL_GROUPS_PERMISSION_ID = 62;

    /**
     * @return array{canView: bool, allGroups: bool}
     */
    public function grants(KdtUser $user): array
    {
        $ids = DB::connection('kdtph')
            ->table('user_permissions')
            ->where('fldEmployeeNum', $user->employeeNumber)
            ->whereIn('permission_id', [self::ACCESS_PERMISSION_ID, self::ALL_GROUPS_PERMISSION_ID])
            ->pluck('permission_id')
            ->map(static fn ($id): int => (int) $id)
            ->all();

        return [
            'canView' => in_array(self::ACCESS_PERMISSION_ID, $ids, true),
            'allGroups' => in_array(self::ALL_GROUPS_PERMISSION_ID, $ids, true),
        ];
    }

    /**
     * Group abbreviations assigned to the employee.
     *
     * @return list<string>
     */
    public function assignedGroups(KdtUser $user): array
    {
        $rows = DB::connection('kdtph')->select(
            'SELECT gl.abbreviation
             FROM kdtphdb_new.employee_group AS eg
             INNER JOIN kdtphdb_new.group_list AS gl ON gl.id = eg.group_id
             WHERE eg.employee_number = ?
             ORDER BY gl.abbreviation',
            [$user->employeeNumber]
        );

        $groups = [];
        foreach ($rows as $row) {
            $abbreviation = trim((string) ($row->abbreviation ?? ''));
            if ($abbreviation === '') {
                continue;
            }
            $groups[$abbreviation] = $abbreviation;
        }

        return array_values($groups);
    }
}
