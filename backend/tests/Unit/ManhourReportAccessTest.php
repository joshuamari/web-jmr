<?php

namespace Tests\Unit;

use App\Services\Reports\ManhourReportAccess;
use App\Services\Reports\ManhourReportQuery;
use PHPUnit\Framework\TestCase;

class ManhourReportAccessTest extends TestCase
{
    public function test_report_permissions_match_the_manhour_category_module(): void
    {
        $this->assertSame(61, ManhourReportAccess::ACCESS_PERMISSION_ID);
        $this->assertSame(62, ManhourReportAccess::ALL_GROUPS_PERMISSION_ID);
    }

    public function test_all_group_access_keeps_every_group(): void
    {
        $payload = $this->payload();
        $visible = ManhourReportQuery::withGroupScope($payload, true, ['ENG']);

        $this->assertSame('all', $visible['groupScope']);
        $this->assertSame(['ENG', 'ANA'], array_column($visible['groups'], 'id'));
        $this->assertCount(2, $visible['employees']);
        $this->assertCount(2, $visible['projects']);
    }

    public function test_assigned_groups_drop_other_groups_and_their_hours(): void
    {
        $visible = ManhourReportQuery::withGroupScope($this->payload(), false, [' eng ']);

        $this->assertSame('assigned', $visible['groupScope']);
        $this->assertSame(['ENG'], array_column($visible['groups'], 'id'));
        $this->assertSame(['ENG::10'], array_column($visible['employees'], 'id'));
        $this->assertSame(['shared'], array_column($visible['projects'], 'id'));
        $this->assertSame(['ENG::10'], array_column($visible['regularEntries'], 'employeeId'));
        $this->assertSame([], $visible['overtimeEntries']);
    }

    public function test_no_assigned_groups_returns_an_empty_report(): void
    {
        $visible = ManhourReportQuery::withGroupScope($this->payload(), false, []);

        $this->assertSame('assigned', $visible['groupScope']);
        $this->assertSame([], $visible['groups']);
        $this->assertSame([], $visible['employees']);
        $this->assertSame([], $visible['projects']);
        $this->assertSame([], $visible['regularEntries']);
        $this->assertSame([], $visible['overtimeEntries']);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(): array
    {
        return [
            'month' => '2026-04',
            'groups' => [
                ['id' => 'ENG', 'name' => 'ENG', 'sortOrder' => 1],
                ['id' => 'ANA', 'name' => 'ANA', 'sortOrder' => 2],
            ],
            'employees' => [
                ['id' => 'ENG::10', 'employeeNo' => '10', 'name' => 'Eng', 'groupId' => 'ENG', 'sortOrder' => 1],
                ['id' => 'ANA::20', 'employeeNo' => '20', 'name' => 'Ana', 'groupId' => 'ANA', 'sortOrder' => 2],
            ],
            'projects' => [
                ['id' => 'shared', 'jrd' => 'S', 'name' => 'Shared', 'classificationId' => 'khi-direct', 'sortOrder' => 1],
                ['id' => 'ana-only', 'jrd' => 'A', 'name' => 'Ana only', 'classificationId' => 'khi-direct', 'sortOrder' => 2],
            ],
            'regularEntries' => [
                ['id' => 'r1', 'month' => '2026-04', 'employeeId' => 'ENG::10', 'projectId' => 'shared', 'hours' => 1.0],
                ['id' => 'r2', 'month' => '2026-04', 'employeeId' => 'ANA::20', 'projectId' => 'shared', 'hours' => 2.0],
            ],
            'overtimeEntries' => [
                ['id' => 'o1', 'month' => '2026-04', 'employeeId' => 'ANA::20', 'projectId' => 'ana-only', 'hours' => 0.5],
            ],
        ];
    }
}
