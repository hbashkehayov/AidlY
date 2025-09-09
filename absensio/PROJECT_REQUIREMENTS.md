# �� Техническо задание - Система за управление на отпуски и болнични

## �� Общо описание

Вътрешна уеб система за управление на отпуски и болнични, достъпна изключително за служители на компанията. Системата осигурява пълен жизнен цикъл на управление на отсъствията - от подаване на молби до генериране на отчети.

### �� Основни цели
- **Автоматизация** на процеса по управление на отпуски и болнични
- **Централизирано** проследяване на отсъствията
- **Роля-базиран достъп** според позицията в компанията
- **Автоматични уведомления** и контрол на лимитите
- **Отчетност** и документиране

### �� Потребителски роли

| Роля | Права и функционалности |
|------|------------------W-------|
| **Служител** | Подаване на молби, качване на болнични, преглед на история и оставащи дни |
| **Тийм лийдър** | Одобряване/отхвърляне на отпуски в своя екип, календар на екипа |
| **Счетоводител** | Преглед на одобрени отпуски, сваляне на PDF документи, болнични |
| **Администратор** | Пълен достъп - управление на екипи, роли, лимити, глобален календар |

---

## �� Технологичен стек

### Frontend
- **Next.js** (App Router) с TypeScript
- **TailwindCSS** за стилизиране
- **shadcn/ui** за UI компоненти

### Backend & Database
- **Supabase** (PostgreSQL, Auth, Storage)
- **Supabase Functions** (Edge Functions)

### Интеграции
- **Email нотификации**: Supabase Functions или Resend API
- **PDF генерация**: @react-pdf/renderer или pdfkit
- **Автентикация**: Supabase Auth

---

## �� База данни - Структура

### Таблица: `users`
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role user_role NOT NULL DEFAULT 'employee',
    team_id UUID REFERENCES teams(id),
    annual_leave_days INTEGER DEFAULT 20,
    used_leave_days INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE user_role AS ENUM ('admin', 'employee', 'team_leader', 'accountant');
```

### Таблица: `teams`
```sql
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    max_on_leave INTEGER DEFAULT 2,
    team_leader_id UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

### Таблица: `leave_requests`
```sql
CREATE TABLE leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) NOT NULL,
    type leave_type NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status request_status DEFAULT 'pending',
    approver_id UUID REFERENCES users(id),
    note TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE leave_type AS ENUM ('paid', 'unpaid', 'sick');
CREATE TYPE request_status AS ENUM ('pending', 'approved', 'rejected');
```

### Таблица: `sick_notes`
```sql
CREATE TABLE sick_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) NOT NULL,
    file_url TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

---

## �� Детайлни изисквания по модули

## I. �� Автентикация и потребителски роли

### Функционалности
- [x] Email + парола автентикация чрез Supabase Auth
- [x] Роля-базиран достъп с middleware проверки
- [x] Автоматичен редирект при неавторизирани заявки
- [x] UI за вход/регистрация и смяна на парола
- [x] Страница "Моят профил" с потребителски данни

### Технически изисквания
- Middleware в Next.js за проверка на роли
- Защитени API routes
- Session management

---

## II. �� Управление на екипи

### Функционалности за администратори
- [x] CRUD операции по екипи
- [x] Назначаване на тийм лийдъри
- [x] Настройка на лимит за едновременно отсъстващи
- [x] Преглед на структурата на екипите

### API Endpoints
```typescript
GET    /api/teams              // Списък с екипи
POST   /api/teams              // Създаване на екип
PUT    /api/teams/:id          // Редакция на екип
DELETE /api/teams/:id          // Изтриване на екип
```

---

## III. �� Заявки за отпуски

### Подаване на заявки
- [x] Форма с валидация за тип, дати, бележка
- [x] Проверка в реално време за лимит на отсъстващи
- [x] Visual warning при надвишаване на лимита
- [x] Автоматично изчисляване на работни дни

### Обработка на заявки
- [x] Автоматично email уведомление до тийм лийдър
- [x] Статус проследяване (pending → approved/rejected)
- [x] Автоматично намаляване на оставащи дни при одобрение
- [x] История на всички заявки за служителя

### Business Logic
```typescript
// Проверка за наличие на дни
const availableDays = user.annual_leave_days - user.used_leave_days;
if (requestedDays > availableDays) {
    throw new Error('Недостатъчно дни отпуск');
}

// Проверка за лимит в екипа
const currentOnLeave = await getTeamMembersOnLeave(teamId, startDate, endDate);
if (currentOnLeave >= team.max_on_leave) {
    showWarning('Надвишен лимит за едновременно отсъстващи');
}
```

---

## IV. �� Качване на болнични

### Функционалности
- [x] Upload интерфейс с Supabase Storage
- [x] Автоматично извличане на дати от файла (optional)
- [x] Валидация на файлов формат (PDF, JPG, PNG)
- [x] Email уведомление до счетоводител

### Видимост
- **Счетоводител**: Всички болнични
- **Администратор**: Всички болнични
- **Тийм лийдър**: Болнични в своя екип
- **Служител**: Собствени болнични

---

## V. ✅ Одобрение на отпуски

### Тийм лийдър интерфейс
- [x] Dashboard с pending заявки от екипа
- [x] Бутони за одобрение/отказ с коментар
- [x] Филтри по дата, тип, служител
- [x] Batch операции за множество заявки

### Администратор интерфейс
- [x] Глобален преглед на всички заявки
- [x] Override права за всички решения
- [x] Статистики и отчети

### Email нотификации
```typescript
// При одобрение
sendEmail({
    to: employee.email,
    subject: 'Отпуската ви е одобрена',
    template: 'leave-approved',
    data: { employee, leaveRequest, approver }
});

// При отказ
sendEmail({
    to: employee.email,
    subject: 'Отпуската ви е отказана',
    template: 'leave-rejected',
    data: { employee, leaveRequest, reason, approver }
});
```

---

## VI. �� Календар

### Визуализация
- [x] Month view календар
- [x] Цветово кодиране по типове отпуск
  - �� Платен отпуск
  - �� Неплатен отпуск  
  - �� Болничен
- [x] Tooltip с детайли (име, период, тип)
- [x] Навигация между месеци

### Филтри и права
- [x] Филтър по екип
- [x] Филтър по период
- [x] Филтър по тип отпуск
- [x] Роля-базирана видимост

### Предупреждения
- [x] Visual индикатор при надвишаване на `max_on_leave`
- [x] Конфликти при припокриване на отпуски
- [x] Статистики за използваност

---

## VII. �� Отчет "Кой отсъства днес"

### Функционалности
- [x] Real-time списък на отсъстващите днес
- [x] Информация: име, екип, тип отпуск, до коя дата
- [x] Export в Excel/PDF
- [x] Email digest за ръководители

### SQL заявка
```sql
SELECT 
    u.name,
    t.name as team_name,
    lr.type,
    lr.end_date
FROM leave_requests lr
JOIN users u ON lr.user_id = u.id
JOIN teams t ON u.team_id = t.id
WHERE lr.status = 'approved'
  AND lr.start_date <= CURRENT_DATE
  AND lr.end_date >= CURRENT_DATE
ORDER BY t.name, u.name;
```

### Права за достъп
- **Администратор**: Всички отсъствия
- **Тийм лийдър**: Отсъствия в своя екип
- **Счетоводител**: Всички отсъствия (read-only)
- **Проектен мениджър**: Конфигурира се при нужда

---

## VIII. �� Генериране и сваляне на PDF

### PDF съдържание
- [x] Фирмена информация и лого
- [x] Данни за служителя
- [x] Период и тип отпуск
- [x] Дата на одобрение
- [x] Подпис (инициали) на служителя
- [x] Подпис (инициали) на одобряващия

### Функционалности за счетоводител
- [x] Bulk download на PDF файлове
- [x] Филтри по дата/екип/служител
- [x] Batch операции
- [x] Archive функционалност

---

## IX. ⚙️ Админ панел

### Потребители
- [x] CRUD операции
- [x] Bulk import от Excel/CSV
- [x] Назначаване на роли
- [x] Настройка на годишни дни отпуск
- [x] Деактивиране на потребители

### Екипи
- [x] Създаване и управление
- [x] Назначаване на тийм лийдъри
- [x] Настройка на лимити
- [x] Преместване на служители между екипи

### Отчети и статистики
- [x] Глобален преглед на отпуски
- [x] Статистики по екипи
- [x] Експорт на данни
- [x] Audit log на действията

### Dashboard карти
```typescript
const adminDashboard = {
    totalEmployees: count(users),
    activeLeaveRequests: count(leave_requests.where(status: 'pending')),
    employeesOnLeaveToday: count(getCurrentlyOnLeave()),
    teamsOverLimit: count(getTeamsOverLimit()),
    sickNotesThisMonth: count(sick_notes.where(created_at: thisMonth))
};
```

---

## X. �� Email нотификации

### Събития и получатели

| Събитие | Получател | Template |
|---------|-----------|----------|
| Подадена нова отпуска | Тийм лийдър + Админ | `leave-request-submitted` |
| Одобрена отпуска | Служител | `leave-approved` |
| Отказана отпуска | Служител | `leave-rejected` |
| Качен болничен | Счетоводител | `sick-note-uploaded` |
| Близо изтичане на отпуск | Служител | `leave-expiring` |
| Наближаваща отпуска | Тийм лийдър | `upcoming-leave-reminder` |

## XI. �� Тестване и Quality Assurance

### Unit тестове
- [x] API endpoints
- [x] Business logic функции
- [x] Валидации и permissions
- [x] Email нотификации

### Integration тестове
- [x] Пълен workflow на заявка за отпуск
- [x] Роля-базиран достъп
- [x] PDF генерация
- [x] Calendar функционалности

### E2E тестове
- [x] User journeys за всяка роля
- [x] Cross-browser тестване
- [x] Mobile responsiveness
- [x] Performance тестове

### Security тестове
- [x] Authentication bypass
- [x] Authorization escalation
- [x] SQL injection защита
- [x] File upload security

---

## �� Deployment план

### Етапи на внедряване

#### Фаза 1: Core functionality
- Автентикация и роли
- Основни CRUD операции
- Базов UI

#### Фаза 2: Workflow
- Заявки за отпуски
- Одобрение процес
- Email нотификации

#### Фаза 3: Advanced features
- Календар
- PDF генерация
- Админ панел

#### Фаза 4: Polish & Testing
- Тестване
- Bug fixes
- Performance optimization
- User training

---

## �� Успешни критерии

### Функционални
- [x] 100% автоматизиран процес на отпуски
- [x] Нулев manual data entry за базови операции
- [x] Real-time visibility на отсъствията
- [x] Автоматично генериране на документи

### Технически
- [x] < 2s време за зареждане на страници
- [x] 99.9% uptime
- [x] Mobile responsive design
- [x] Browser compatibility (Chrome, Firefox, Safari, Edge)

### Потребителски
- [x] Интуитивен интерфейс
- [x] Минимално обучение за използване
- [x] Позитивен feedback от служители
- [x] Намаляване на административното време с 80%

---

## �� Поддръжка и развитие

### Документация
- User manual за всяка роля
- Admin guide за конфигурация
- API documentation
- Troubleshooting guide

### Maintenance план
- Regular backups
- Security updates
- Feature enhancements
- Performance monitoring
- Оптимизация на заявки към SupabaseWI 