<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('searches', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('origin', 3);
            $table->string('destination', 3);
            $table->date('departure_date');
            $table->unsignedSmallInteger('adults');
            $table->boolean('skip_cache');
            $table->string('request_key');
            $table->string('status', 20);
            // Grows with every visible change, so a browser can tell which snapshot is newer.
            $table->unsignedInteger('version')->default(1);
            $table->timestampTz('started_at', 3);
            $table->timestampTz('deadline_at', 3);
            $table->timestampTz('completed_at', 3)->nullable();

            $table->index('started_at');
        });

        // The database itself guarantees that identical searches at the same time share one run.
        DB::statement("CREATE UNIQUE INDEX searches_one_running ON searches (request_key) WHERE status = 'running'");

        Schema::create('supplier_runs', function (Blueprint $table): void {
            $table->id();
            $table->foreignUuid('search_id')->constrained()->cascadeOnDelete();
            $table->string('supplier', 50);
            $table->string('status', 20);
            $table->string('source', 20)->nullable();
            $table->string('error')->nullable();
            $table->timestampTz('started_at', 3)->nullable();
            $table->timestampTz('first_offer_at', 3)->nullable();
            $table->timestampTz('finished_at', 3)->nullable();

            $table->unique(['search_id', 'supplier']);
        });

        Schema::create('offers', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('search_id')->constrained()->cascadeOnDelete();
            $table->string('supplier', 50);
            $table->string('supplier_offer_id');
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->jsonb('segments');
            $table->string('source', 20);
            $table->timestampTz('price_checked_at', 3);

            // Saving the same offer twice updates it, so a repeated job cannot create copies.
            $table->unique(['search_id', 'supplier', 'supplier_offer_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('offers');
        Schema::dropIfExists('supplier_runs');
        Schema::dropIfExists('searches');
    }
};
