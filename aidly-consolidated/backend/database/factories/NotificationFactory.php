<?php

namespace Database\Factories;

use App\Models\Notification;
use App\Models\User;
use App\Models\Ticket;
use Illuminate\Database\Eloquent\Factories\Factory;

class NotificationFactory extends Factory
{
    protected $model = Notification::class;

    public function definition(): array
    {
        return [
            'type' => $this->faker->randomElement(['ticket_created', 'ticket_assigned', 'comment_added', 'status_changed']),
            'notifiable_type' => User::class,
            'notifiable_id' => User::factory(),
            'ticket_id' => Ticket::factory(),
            'title' => $this->faker->sentence(4),
            'message' => $this->faker->sentence(10),
            'data' => [
                'ticket_number' => 'TKT-' . str_pad($this->faker->randomNumber(6), 6, '0', STR_PAD_LEFT),
                'ticket_id' => $this->faker->uuid(),
            ],
            'channel' => 'database',
            'is_read' => false,
            'read_at' => null,
        ];
    }

    public function read(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_read' => true,
            'read_at' => now(),
        ]);
    }
}
