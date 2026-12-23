import os
from project.settings import *

# Override the settings for testing
# We use the standard app name so admin.py is loaded.

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django_extensions',
    'rest_framework',
    'rest_api',
    'registration',
    'cleaning',
]

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': ':memory:',
    }
}

if not os.environ.get('SECRET_KEY'):
    os.environ['SECRET_KEY'] = 'dummy-key'
