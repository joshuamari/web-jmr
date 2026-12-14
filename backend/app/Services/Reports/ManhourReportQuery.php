<?php

namespace App\Services\Reports;

use DateTimeImmutable;
use Illuminate\Support\Facades\DB;

class ManhourReportQuery
{
    /**
     * One calendar month of regular and overtime hours.
     * Leave (fldMHType 2) is omitted. Hours are minutes divided by 60.
     *
     * When $allGroups is false, only $assignedGroups remain in the payload.
     *
     * @param  list<string>  $assignedGroups
     * @return array<string, mixed>
     */
    public function forMonth(string $month, bool $allGroups, array $assignedGroups = []): array
    {
        $start = $month.'-01';
        $end = (new DateTimeImmutable($start))->modify('first day of next month')->format('Y-m-d');

        $rows = DB::connection('webjmr')->select(
            'SELECT
                dr.fldEmployeeNum AS employee_num,
                dr.fldProject AS project_id,
                pt.fldProject AS project_name,
                pt.fldOrder AS project_order,
                pt.fldDirect AS direct_flag,
                pt.fldKHIIndirect AS khi_indirect,
                pt.fldGroup AS project_group,
                dr.fldGroup AS daily_group,
                dr.fldMHType AS mh_type,
                SUM(dr.fldDuration) AS minutes
            FROM dailyreport AS dr
            INNER JOIN projectstable AS pt ON pt.fldID = dr.fldProject
            WHERE dr.fldDate >= ? AND dr.fldDate < ?
              AND dr.fldMHType IN (0, 1)
              AND dr.fldEmployeeNum IS NOT NULL
            GROUP BY
                dr.fldEmployeeNum,
                dr.fldProject,
                pt.fldProject,
                pt.fldOrder,
                pt.fldDirect,
                pt.fldKHIIndirect,
                pt.fldGroup,
                dr.fldGroup,
                dr.fldMHType',
            [$start, $end]
        );

        $grouped = [];
        foreach ($rows as $row) {
            $employeeNum = (int) $row->employee_num;
            if ($employeeNum <= 0) {
                continue;
            }

            $classificationId = ManhourCategoryRules::classificationId(
                (int) $row->direct_flag,
                (int) $row->khi_indirect
            );
            $group = ManhourCategoryRules::reportGroup($row->project_group, $row->daily_group);
            if ($classificationId === null || $group === null) {
                continue;
            }

            $projectId = (string) $row->project_id;
            $key = $group."\x1f".$employeeNum."\x1f".$projectId."\x1f".((int) $row->mh_type);
            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'group' => $group,
                    'employeeNum' => $employeeNum,
                    'projectId' => $projectId,
                    'projectName' => trim((string) $row->project_name),
                    'projectOrder' => trim((string) ($row->project_order ?? '')),
                    'classificationId' => $classificationId,
                    'mhType' => (int) $row->mh_type,
                    'minutes' => 0.0,
                ];
            }
            $grouped[$key]['minutes'] += (float) $row->minutes;
        }

        $names = $this->employeeNames(array_map(
            static fn (array $entry): int => $entry['employeeNum'],
            array_values($grouped)
        ));

        $groups = [];
        $employees = [];
        $projects = [];
        $regularEntries = [];
        $overtimeEntries = [];

        foreach ($grouped as $entry) {
            $hours = ManhourCategoryRules::hoursFromMinutes($entry['minutes']);
            $groupId = $entry['group'];
            $employeeId = $groupId.'::'.$entry['employeeNum'];
            $projectId = $entry['projectId'];

            $groups[$groupId] = [
                'id' => $groupId,
                'name' => $groupId,
            ];
            $employees[$employeeId] = [
                'id' => $employeeId,
                'employeeNo' => (string) $entry['employeeNum'],
                'name' => $names[$entry['employeeNum']] ?? (string) $entry['employeeNum'],
                'groupId' => $groupId,
            ];
            $projects[$projectId] = [
                'id' => $projectId,
                'jrd' => $entry['projectOrder'],
                'name' => $entry['projectName'] !== '' ? $entry['projectName'] : $projectId,
                'classificationId' => $entry['classificationId'],
            ];

            $hourEntry = [
                'id' => $employeeId.'::'.$projectId.'::'.$entry['mhType'],
                'month' => $month,
                'employeeId' => $employeeId,
                'projectId' => $projectId,
                'hours' => $hours,
            ];
            if ($entry['mhType'] === 1) {
                $overtimeEntries[] = $hourEntry;
            } else {
                $regularEntries[] = $hourEntry;
            }
        }

        $groupRows = array_values($groups);
        usort($groupRows, static fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));
        foreach ($groupRows as $index => &$group) {
            $group['sortOrder'] = $index + 1;
        }
        unset($group);

        $employeeRows = array_values($employees);
        usort($employeeRows, static function (array $a, array $b): int {
            $group = strcasecmp($a['groupId'], $b['groupId']);

            return $group !== 0 ? $group : strnatcmp($a['employeeNo'], $b['employeeNo']);
        });
        foreach ($employeeRows as $index => &$employee) {
            $employee['sortOrder'] = $index + 1;
        }
        unset($employee);

        $classOrder = [];
        foreach (ManhourCategoryRules::classifications() as $classification) {
            $classOrder[$classification['id']] = $classification['sortOrder'];
        }
        $projectRows = array_values($projects);
        usort($projectRows, static function (array $a, array $b) use ($classOrder): int {
            $class = ($classOrder[$a['classificationId']] ?? 0) <=> ($classOrder[$b['classificationId']] ?? 0);
            if ($class !== 0) {
                return $class;
            }
            $name = strcasecmp($a['name'], $b['name']);

            return $name !== 0 ? $name : strcasecmp($a['jrd'], $b['jrd']);
        });
        foreach ($projectRows as $index => &$project) {
            $project['sortOrder'] = $index + 1;
        }
        unset($project);

        return self::withGroupScope([
            'month' => $month,
            'requestTypes' => [],
            'classifications' => ManhourCategoryRules::classifications(),
            'groups' => $groupRows,
            'employees' => $employeeRows,
            'projects' => $projectRows,
            'regularEntries' => $regularEntries,
            'overtimeEntries' => $overtimeEntries,
        ], $allGroups, $assignedGroups);
    }

    /**
     * Keep every group, or only the abbreviations assigned to the user.
     * Projects and hour rows that belong only to a removed group are removed too.
     *
     * @param  array<string, mixed>  $payload
     * @param  list<string>  $assignedGroups
     * @return array<string, mixed>
     */
    public static function withGroupScope(array $payload, bool $allGroups, array $assignedGroups): array
    {
        if ($allGroups) {
            $payload['groupScope'] = 'all';

            return $payload;
        }

        $allowed = [];
        foreach ($assignedGroups as $group) {
            $key = strtoupper(trim($group));
            if ($key !== '') {
                $allowed[$key] = true;
            }
        }

        $groups = array_values(array_filter(
            $payload['groups'],
            static fn (array $group): bool => isset($allowed[strtoupper((string) $group['id'])])
        ));
        $employees = array_values(array_filter(
            $payload['employees'],
            static fn (array $employee): bool => isset($allowed[strtoupper((string) $employee['groupId'])])
        ));
        $employeeIds = [];
        foreach ($employees as $employee) {
            $employeeIds[(string) $employee['id']] = true;
        }
        $regularEntries = array_values(array_filter(
            $payload['regularEntries'],
            static fn (array $entry): bool => isset($employeeIds[(string) $entry['employeeId']])
        ));
        $overtimeEntries = array_values(array_filter(
            $payload['overtimeEntries'],
            static fn (array $entry): bool => isset($employeeIds[(string) $entry['employeeId']])
        ));
        $projectIds = [];
        foreach ([$regularEntries, $overtimeEntries] as $entries) {
            foreach ($entries as $entry) {
                $projectIds[(string) $entry['projectId']] = true;
            }
        }
        $projects = array_values(array_filter(
            $payload['projects'],
            static fn (array $project): bool => isset($projectIds[(string) $project['id']])
        ));

        $payload['groupScope'] = 'assigned';
        $payload['groups'] = $groups;
        $payload['employees'] = $employees;
        $payload['projects'] = $projects;
        $payload['regularEntries'] = $regularEntries;
        $payload['overtimeEntries'] = $overtimeEntries;

        return $payload;
    }

    /**
     * @param  list<int>  $employeeNumbers
     * @return array<int, string>
     */
    private function employeeNames(array $employeeNumbers): array
    {
        $employeeNumbers = array_values(array_unique($employeeNumbers));
        if ($employeeNumbers === []) {
            return [];
        }

        $names = [];
        foreach (array_chunk($employeeNumbers, 500) as $chunk) {
            $rows = DB::connection('kdtph')->table('emp_prof')
                ->whereIn('fldEmployeeNum', $chunk)
                ->get(['fldEmployeeNum', 'fldSurname', 'fldFirstname']);
            foreach ($rows as $row) {
                $surname = trim((string) ($row->fldSurname ?? ''));
                $firstname = trim((string) ($row->fldFirstname ?? ''));
                if ($surname !== '' && $firstname !== '') {
                    $name = $surname.', '.$firstname;
                } else {
                    $name = $surname !== '' ? $surname : $firstname;
                }
                if ($name === '') {
                    continue;
                }
                $names[(int) $row->fldEmployeeNum] = $name;
            }
        }

        return $names;
    }
}
