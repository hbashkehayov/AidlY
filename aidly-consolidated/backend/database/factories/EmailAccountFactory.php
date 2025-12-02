<?php

namespace Database\Factories;

use App\Models\EmailAccount;
use Illuminate\Database\Eloquent\Factories\Factory;

class EmailAccountFactory extends Factory
{
    protected $model = EmailAccount::class;

    public function definition(): array
    {
        return [
            'name' => $this->faker->company() . ' Support',
            'email' => $this->faker->unique()->safeEmail(),
            'username' => $this->faker->userName(),
            'password' => 'test_encrypted_password_placeholder', // Plain text for testing; real encryption happens in model
            'imap_host' => 'imap.' . $this->faker->domainName(),
            'imap_port' => 993,
            'imap_encryption' => 'ssl',
            'smtp_host' => 'smtp.' . $this->faker->domainName(),
            'smtp_port' => 587,
            'smtp_encryption' => 'tls',
            'is_active' => true,
            'is_default' => false,
            'last_fetched_at' => null,
        ];
    }

    public function default(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_default' => true,
        ]);
    }

    public function inactive(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_active' => false,
        ]);
    }
}
