<?php

namespace Tests\Unit;

use App\Services\Reports\ManhourCategoryRules;
use PHPUnit\Framework\TestCase;

class ManhourCategoryRulesTest extends TestCase
{
    public function test_direct_flag_chooses_the_category(): void
    {
        $this->assertSame(ManhourCategoryRules::KDT_INDIRECT, ManhourCategoryRules::classificationId(0, 1));
        $this->assertSame(ManhourCategoryRules::KDT_INDIRECT, ManhourCategoryRules::classificationId(0, 0));
        $this->assertSame(ManhourCategoryRules::KHI_DIRECT, ManhourCategoryRules::classificationId(1, 0));
        $this->assertSame(ManhourCategoryRules::KHI_INDIRECT, ManhourCategoryRules::classificationId(1, 1));
        $this->assertSame(ManhourCategoryRules::KHI_DIRECT, ManhourCategoryRules::classificationId(1, 2));
        $this->assertNull(ManhourCategoryRules::classificationId(3, 0));
    }

    public function test_missing_project_group_uses_the_daily_report_group(): void
    {
        $this->assertSame('ENG', ManhourCategoryRules::reportGroup('ENG', 'ANA'));
        $this->assertSame('ENG', ManhourCategoryRules::reportGroup(' ENG ', ''));
        $this->assertSame('ANA', ManhourCategoryRules::reportGroup(null, ' ANA '));
        $this->assertSame('ANA', ManhourCategoryRules::reportGroup('', 'ANA'));
        $this->assertNull(ManhourCategoryRules::reportGroup(null, ' '));
    }

    public function test_minutes_become_hours_rounded_to_two_decimals(): void
    {
        $this->assertSame(1.0, ManhourCategoryRules::hoursFromMinutes(60));
        $this->assertSame(0.5, ManhourCategoryRules::hoursFromMinutes(30));
        $this->assertSame(0.33, ManhourCategoryRules::hoursFromMinutes(20));
        $this->assertSame(0.0, ManhourCategoryRules::hoursFromMinutes(0));
    }
}
