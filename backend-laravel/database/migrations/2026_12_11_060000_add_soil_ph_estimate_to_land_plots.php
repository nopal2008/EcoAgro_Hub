<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('land_plots', function (Blueprint $table): void {
            $table->decimal('soil_ph_estimate', 4, 2)->nullable()->after('soil_type');
        });
    }

    public function down(): void
    {
        Schema::table('land_plots', function (Blueprint $table): void {
            $table->dropColumn('soil_ph_estimate');
        });
    }
};
