FROM php:8.3-cli-alpine

RUN docker-php-ext-install pdo_mysql

WORKDIR /var/www/html
COPY backend ./backend

EXPOSE 8000
CMD ["php", "-S", "0.0.0.0:8000", "-t", "backend", "backend/index.php"]