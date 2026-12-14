<?php

namespace Tests\Unit;

use App\Services\Auth\AppShellAccess;
use PHPUnit\Framework\TestCase;

class AppShellAccessTest extends TestCase
{
    public function test_only_the_two_builders_can_open_the_new_shell(): void
    {
        $this->assertTrue(AppShellAccess::allows(464));
        $this->assertTrue(AppShellAccess::allows(487));
        $this->assertFalse(AppShellAccess::allows(1));
        $this->assertFalse(AppShellAccess::allows(0));
    }
}
